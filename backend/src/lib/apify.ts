import { env } from "../env";

export type { ScrapedJob, ScrapeOpts } from "./apifyJobs";
export { isGlobalRemoteClient } from "./apifyJobs";

export interface ScrapedLinkedinExperience {
  title: string;
  company: string;
  duration: string | null;
  location: string | null;
  description: string | null;
}

export interface ScrapedLinkedinEducation {
  school: string;
  degree: string | null;
  field: string | null;
  duration: string | null;
}

export interface ScrapedLinkedinProfile {
  profileUrl: string;
  fullName: string | null;
  headline: string | null;
  about: string | null;
  location: string | null;
  currentRole: string | null;
  currentCompany: string | null;
  experiences: ScrapedLinkedinExperience[];
  education: ScrapedLinkedinEducation[];
  skills: string[];
  followerCount: number | null;
  connectionCount: number | null;
}

export function isApifyConfigured(): boolean {
  return !!env.APIFY_API_KEY;
}

export class ApifyApprovalRequiredError extends Error {
  approvalUrl: string;
  actorId: string;
  constructor(actorId: string, approvalUrl: string) {
    super(
      `Apify actor "${actorId}" needs one-time approval. Open this URL in your browser, click Approve, then retry: ${approvalUrl}`
    );
    this.name = "ApifyApprovalRequiredError";
    this.actorId = actorId;
    this.approvalUrl = approvalUrl;
  }
}

export async function runActor<T = Record<string, unknown>>(
  actorId: string,
  input: Record<string, unknown>,
  timeoutSecs = 180,
  memoryMb = 256,
): Promise<T[]> {
  const url = new URL(`https://api.apify.com/v2/acts/${actorId}/run-sync-get-dataset-items`);
  url.searchParams.set("token", env.APIFY_API_KEY ?? "");
  url.searchParams.set("timeout", String(timeoutSecs));
  url.searchParams.set("memory", String(memoryMb));

  const res = await fetch(url.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout((timeoutSecs + 30) * 1000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    try {
      const parsed = JSON.parse(text) as {
        error?: { type?: string; message?: string; data?: { approvalUrl?: string } };
      };
      if (
        parsed?.error?.type === "full-permission-actor-not-approved" &&
        parsed.error.data?.approvalUrl
      ) {
        throw new ApifyApprovalRequiredError(actorId, parsed.error.data.approvalUrl);
      }
      if (parsed?.error?.type === "actor-is-not-rented") {
        throw new Error(
          `Apify ${actorId} not rented — paid actor with expired free trial. Rent the actor in Apify console.`,
        );
      }
      if (parsed?.error?.message) {
        throw new Error(`Apify ${actorId} (HTTP ${res.status}, ${parsed.error.type ?? "error"}): ${parsed.error.message}`);
      }
    } catch (e) {
      if (e instanceof ApifyApprovalRequiredError) throw e;
      if (e instanceof Error && e.message.startsWith("Apify ")) throw e;
    }
    throw new Error(`Apify ${actorId}: HTTP ${res.status} – ${text.slice(0, 300)}`);
  }

  return (await res.json()) as T[];
}

export async function scrapeLinkedinProfile(
  profileUrl: string
): Promise<ScrapedLinkedinProfile> {
  const normalized = profileUrl.trim().replace(/\/$/, "");
  if (!/linkedin\.com\/in\//i.test(normalized)) {
    throw new Error("Not a LinkedIn profile URL (expected linkedin.com/in/…)");
  }

  const actorId =
    process.env.APIFY_LINKEDIN_PROFILE_ACTOR || "apimaestro~linkedin-profile-detail";

  const usernameMatch = normalized.match(/linkedin\.com\/in\/([^/?#]+)/i);
  const username = usernameMatch?.[1] ?? "";
  if (!username) {
    throw new Error("Could not extract username from URL");
  }

  const isApimaestro = actorId.startsWith("apimaestro~");
  const input: Record<string, unknown> = isApimaestro
    ? { username }
    : { profileUrls: [normalized] };

  const items = await runActor<Record<string, unknown>>(actorId, input, 240);

  const raw = items[0];
  if (!raw) {
    throw new Error("Profile not found or private");
  }

  const returnedRaw = raw as Record<string, unknown>;
  const returnedBasic = (returnedRaw.basic_info ?? returnedRaw.basicInfo ?? {}) as Record<string, unknown>;
  const returnedUrlOrUsername = String(
    returnedBasic.public_identifier ??
      returnedBasic.publicIdentifier ??
      returnedBasic.username ??
      returnedRaw.publicIdentifier ??
      returnedRaw.username ??
      returnedRaw.url ??
      returnedRaw.profileUrl ??
      ""
  ).toLowerCase();
  if (
    returnedUrlOrUsername &&
    !returnedUrlOrUsername.includes(username.toLowerCase())
  ) {
    throw new Error(
      `Apify returned data for a different profile (got "${returnedUrlOrUsername}", expected "${username}"). The actor may have ignored the input — please report this so we can fix the actor input format.`
    );
  }

  const basic = (raw.basic_info ?? raw.basicInfo ?? {}) as Record<string, unknown>;
  const flat: Record<string, unknown> = { ...basic, ...raw };

  const arr = (v: unknown): Record<string, unknown>[] =>
    Array.isArray(v) ? (v as Record<string, unknown>[]) : [];
  const str = (v: unknown): string | null => {
    if (v == null) return null;
    const s = String(v).trim();
    return s ? s : null;
  };
  const num = (v: unknown): number | null => {
    if (v == null || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  const join = (a: unknown, b: unknown): string | null => {
    const left = a == null ? "" : String(a).trim();
    const right = b == null ? "" : String(b).trim();
    const combined = `${left} ${right}`.trim();
    return combined || null;
  };

  const expRaw = arr(raw.experience).length > 0 ? arr(raw.experience) : arr(raw.experiences);
  const experiences: ScrapedLinkedinExperience[] = expRaw
    .map((e) => ({
      title: String(e.title ?? e.position ?? e.role ?? "").trim(),
      company: String(
        e.company ?? e.companyName ?? e.company_name ?? e.subtitle ?? ""
      ).trim(),
      duration: str(e.date_range ?? e.dateRange ?? e.duration ?? e.caption),
      location: str(e.location ?? e.metadata),
      description: str(e.description ?? e.subComponents),
    }))
    .filter((e) => e.title || e.company);

  const eduRaw = arr(raw.education).length > 0 ? arr(raw.education) : arr(raw.educations);
  const education: ScrapedLinkedinEducation[] = eduRaw
    .map((e) => ({
      school: String(e.school ?? e.schoolName ?? e.school_name ?? e.title ?? "").trim(),
      degree: str(e.degree ?? e.subtitle),
      field: str(e.field_of_study ?? e.fieldOfStudy ?? e.field),
      duration: str(e.date_range ?? e.dateRange ?? e.duration ?? e.caption),
    }))
    .filter((e) => e.school);

  const skillsRaw = raw.skills ?? raw.topSkillsByEndorsements ?? [];
  const skills: string[] = arr(skillsRaw)
    .map((s) => String(s.name ?? s.title ?? s.skill ?? s).trim())
    .filter(Boolean);

  return {
    profileUrl: normalized,
    fullName: str(
      flat.fullName ??
        flat.full_name ??
        flat.name ??
        join(flat.first_name ?? flat.firstName, flat.last_name ?? flat.lastName)
    ),
    headline: str(flat.headline ?? flat.subtitle),
    about: str(flat.about ?? flat.summary ?? flat.description),
    location: str(
      flat.location ?? flat.addressWithCountry ?? flat.geoLocationName ?? flat.country
    ),
    currentRole: str(flat.current_position ?? flat.jobTitle ?? experiences[0]?.title),
    currentCompany: str(
      flat.current_company ?? flat.companyName ?? experiences[0]?.company
    ),
    experiences,
    education,
    skills,
    followerCount: num(flat.follower_count ?? flat.followers ?? flat.followerCount),
    connectionCount: num(
      flat.connection_count ?? flat.connections ?? flat.connectionCount
    ),
  };
}

export async function findEmailViaApifyLinkedin(
  linkedinUrl: string,
): Promise<{ email: string | null; phone: string | null }> {
  const items = await runActor<Record<string, unknown>>("blitzapi~linkedin-email-finder", {
    profileUrls: [linkedinUrl],
    linkedinUrls: [linkedinUrl],
    urls: [linkedinUrl],
  });

  const first = items[0];
  if (!first) return { email: null, phone: null };

  const rawEmail =
    first.work_email ??
    first.workEmail ??
    first.email ??
    first.professionalEmail ??
    first.business_email ??
    first.personal_email ??
    first.personalEmail ??
    null;

  const email = typeof rawEmail === "string" && rawEmail.includes("@")
    ? rawEmail.trim().toLowerCase()
    : null;

  const rawPhone = first.phone ?? first.phone_number ?? first.phoneNumber ?? null;
  const phone = typeof rawPhone === "string" && rawPhone.trim() ? rawPhone.trim() : null;

  return { email, phone };
}
