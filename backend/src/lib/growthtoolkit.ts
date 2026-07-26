import { env } from "../env";

const BASE_URL = "https://api.appconnector.pro";

// ============= RESULT TYPES =============

export interface EmailFinderResult {
  email: string | null;
  score: number;
  status: string; // "valid", "risky", "unknown"
  domain: string;
}

export interface EmailVerifyResult {
  email: string;
  status: string; // "valid", "risky", "invalid", "unknown"
  score: number;
  isDeliverable: boolean;
  isFreeProvider: boolean;
  isValid: boolean;
  mxDomain: string | null;
  mxProvider: string | null; // "google" | "microsoft" | other inferred from mxDomain
}

export interface LinkedinEnrichResult {
  fullName: string | null;
  firstName: string | null;
  lastName: string | null;
  headline: string | null;
  location: string | null;
  company: string | null;
  title: string | null;
  workEmail: string | null;
  personalEmail: string | null;
  emails: string[]; // deduped, lowercased, prioritized: work > current_professional > unlock_details > personal
  phone: string | null;
  linkedinUrl: string;
}

export interface EmailEnrichResult {
  fullName: string | null;
  company: string | null;
  title: string | null;
  linkedinUrl: string | null;
  location: string | null;
  phone: string | null;
}

// ============= CONFIG CHECK =============

export function isGrowthtoolkitConfigured(): boolean {
  return !!env.GROWTHTOOLKIT_API_KEY && env.GROWTHTOOLKIT_API_KEY.length > 0;
}

// ============= RATE LIMITER =============

let lastRequestTime = 0;

async function rateLimitedFetch(
  url: string,
  options?: RequestInit
): Promise<Response> {
  const now = Date.now();
  const elapsed = now - lastRequestTime;
  if (elapsed < 500) {
    // 2 req/sec = 500ms minimum gap
    await new Promise((r) => setTimeout(r, 500 - elapsed));
  }
  lastRequestTime = Date.now();

  const headers: Record<string, string> = {
    "x-api-key": env.GROWTHTOOLKIT_API_KEY,
    "Content-Type": "application/json",
    ...(options?.headers as Record<string, string> | undefined),
  };

  const res = await fetch(url, { ...options, headers });

  if (res.status === 429) {
    let waitSec = 3;
    try {
      const body: any = await res.json();
      waitSec = body?.data?.sec ?? 3;
    } catch {
      // use default wait time
    }
    console.log(
      `[growthtoolkit] Rate limited, waiting ${waitSec}s before retry`
    );
    await new Promise((r) => setTimeout(r, waitSec * 1000));
    return rateLimitedFetch(url, options); // retry
  }

  return res;
}

// ============= TASK POLLING =============

const POLL_INTERVAL_MS = 3000;
const MAX_POLL_ATTEMPTS = 20; // 60 seconds max

async function pollTask<T>(taskId: string): Promise<T> {
  for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt++) {
    const res = await rateLimitedFetch(
      `${BASE_URL}/tasks/status/${taskId}/`
    );

    if (!res.ok) {
      throw new Error(
        `[growthtoolkit] Task poll failed with status ${res.status}`
      );
    }

    const body: any = await res.json();
    const status = body?.data?.status ?? body?.status;

    if (status === "finished") {
      return (body?.data?.result ?? body?.data) as T;
    }

    if (status === "failed" || status === "error") {
      throw new Error(
        `[growthtoolkit] Task ${taskId} failed: ${JSON.stringify(body?.data?.error ?? body?.error ?? "unknown error")}`
      );
    }

    // Still processing, wait before next poll
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
  }

  throw new Error(
    `[growthtoolkit] Task ${taskId} timed out after ${MAX_POLL_ATTEMPTS * POLL_INTERVAL_MS / 1000}s`
  );
}

// ============= API FUNCTIONS =============

/**
 * Email Finder - finds professional email for a person at a company
 * GET /email-finder/?first_name=X&last_name=Y&domain=Z
 */
export async function findEmail(
  firstName: string,
  lastName: string,
  domain: string
): Promise<EmailFinderResult> {
  const params = new URLSearchParams({
    first_name: firstName,
    last_name: lastName,
    domain,
  });

  const res = await rateLimitedFetch(
    `${BASE_URL}/email-finder/?${params.toString()}`
  );

  if (!res.ok) {
    throw new Error(
      `[growthtoolkit] Email finder failed with status ${res.status}`
    );
  }

  const body: any = await res.json();
  const data = body?.data ?? body;

  return {
    email: data?.email ?? null,
    score: typeof data?.score === "number" ? data.score : 0,
    status: data?.status ?? "unknown",
    domain: data?.domain ?? domain,
  };
}

/**
 * Email Verifier - checks if email is deliverable
 * GET /email-verifier/?email=X
 */
export async function verifyEmail(
  email: string
): Promise<EmailVerifyResult> {
  const params = new URLSearchParams({ email });

  const res = await rateLimitedFetch(
    `${BASE_URL}/email-verifier/?${params.toString()}`
  );

  if (!res.ok) {
    throw new Error(
      `[growthtoolkit] Email verifier failed with status ${res.status}`
    );
  }

  const body: any = await res.json();
  const data = body?.data ?? body;

  const mxDomain: string | null = data?.mx_domain ?? data?.mxDomain ?? null;
  const isValid = data?.is_valid ?? data?.isValid ?? (data?.status === "valid");

  return {
    email: data?.email ?? email,
    status: data?.status ?? "unknown",
    score: typeof data?.score === "number" ? data.score : 0,
    isDeliverable: data?.is_deliverable ?? data?.isDeliverable ?? false,
    isFreeProvider: data?.is_free_provider ?? data?.isFreeProvider ?? false,
    isValid: !!isValid,
    mxDomain,
    mxProvider: inferMxProvider(mxDomain),
  };
}

export function inferMxProvider(mxDomain: string | null): string | null {
  if (!mxDomain) return null;
  const m = mxDomain.toLowerCase();
  if (/google|googlemail|gmail|aspmx\.l\.google\.com/.test(m)) return "google";
  if (/outlook|office365|microsoft|protection\.outlook/.test(m)) return "microsoft";
  if (/proofpoint|pphosted/.test(m)) return "proofpoint";
  if (/mimecast/.test(m)) return "mimecast";
  if (/zoho/.test(m)) return "zoho";
  if (/yahoodns|yahoo/.test(m)) return "yahoo";
  return "other";
}

export function isVerifierBlind(mxProvider: string | null): boolean {
  return mxProvider === "google" || mxProvider === "microsoft";
}

/**
 * LinkedIn Enrichment - gets full profile data from LinkedIn URL
 * POST /enrichment/linkedin/ with body {url, unlock_emails: 1, unlock_phone: 1}
 * Returns task_id, must poll for result
 */
export async function enrichLinkedin(
  linkedinUrl: string
): Promise<LinkedinEnrichResult> {
  const res = await rateLimitedFetch(`${BASE_URL}/enrichment/linkedin/`, {
    method: "POST",
    body: JSON.stringify({
      url: linkedinUrl,
      unlock_emails: 1,
      unlock_phone: 1,
    }),
  });

  const body: any = await res.json();

  if (!res.ok || body?.success === false) {
    const credits = body?.data?.credits_left ?? body?.data?.feature_details?.credits_left;
    if (credits === 0 || body?.data?.credits_required) {
      throw new Error(
        "[growthtoolkit] Insufficient credits for LinkedIn enrichment. Please recharge your Growthtoolkit account."
      );
    }
    throw new Error(
      `[growthtoolkit] LinkedIn enrichment failed: ${JSON.stringify(body?.data ?? body)}`
    );
  }

  const taskId = body?.data?.task_id ?? body?.task_id;

  if (!taskId) {
    throw new Error(
      "[growthtoolkit] LinkedIn enrichment did not return a task_id"
    );
  }

  const result = await pollTask<Record<string, any>>(taskId);

  const workEmail: string | null = normalizeEmail(result?.work_email);
  const personalEmail: string | null = normalizeEmail(result?.personal_email);

  // result.emails is [{address, type}], NOT string[]. Bucket by type.
  const professionalAddresses: string[] = [];
  const personalAddresses: string[] = [];
  const otherAddresses: string[] = [];
  if (Array.isArray(result?.emails)) {
    for (const entry of result.emails) {
      if (!entry) continue;
      const addr =
        typeof entry === "string"
          ? entry
          : (entry.address ?? entry.email ?? null);
      const norm = normalizeEmail(addr);
      if (!norm) continue;
      const type = (typeof entry === "object" && entry?.type) ? String(entry.type) : "";
      if (type === "current_professional" || type === "professional") {
        professionalAddresses.push(norm);
      } else if (type === "personal") {
        personalAddresses.push(norm);
      } else {
        otherAddresses.push(norm);
      }
    }
  }

  const unlockEmails: string[] = Array.isArray(result?.unlock_details?.emails)
    ? result.unlock_details.emails
        .map((e: unknown) => normalizeEmail(typeof e === "string" ? e : null))
        .filter((e: string | null): e is string => !!e)
    : [];

  // Priority: work_email > current_professional > unlock_details > personal_email > personal entries > other
  const orderedRaw: (string | null)[] = [
    workEmail,
    ...professionalAddresses,
    ...unlockEmails,
    personalEmail,
    ...personalAddresses,
    ...otherAddresses,
  ];
  const seen = new Set<string>();
  const emails: string[] = [];
  for (const e of orderedRaw) {
    if (!e) continue;
    if (seen.has(e)) continue;
    seen.add(e);
    emails.push(e);
  }

  const phone: string | null = (() => {
    if (Array.isArray(result?.phone_numbers) && result.phone_numbers.length > 0) {
      const p = result.phone_numbers[0];
      if (typeof p === "string" && p.trim()) return p.trim();
      if (p && typeof p === "object") {
        const num = p.number ?? p.phone ?? p.value;
        if (typeof num === "string" && num.trim()) return num.trim();
      }
    }
    return result?.phone ?? result?.phone_number ?? null;
  })();

  return {
    fullName: result?.full_name ?? result?.fullName ?? null,
    firstName: result?.first_name ?? result?.firstName ?? null,
    lastName: result?.last_name ?? result?.lastName ?? null,
    headline: result?.headline ?? null,
    location: result?.location ?? result?.city ?? null,
    company:
      result?.job_company?.name ??
      result?.company ??
      result?.company_name ??
      null,
    title:
      result?.job_title ??
      result?.title ??
      result?.position ??
      null,
    workEmail,
    personalEmail,
    emails,
    phone,
    linkedinUrl: result?.linkedin_url ?? result?.linkedinUrl ?? linkedinUrl,
  };
}

function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  if (!trimmed.includes("@") || !trimmed.includes(".")) return null;
  return trimmed;
}

/**
 * Email Enrichment - gets person info from email
 * GET /enrichment/email/?email=X
 * Returns task_id, must poll for result
 */
export async function enrichEmail(
  email: string
): Promise<EmailEnrichResult> {
  const params = new URLSearchParams({ email });

  const res = await rateLimitedFetch(
    `${BASE_URL}/enrichment/email/?${params.toString()}`
  );

  if (!res.ok) {
    throw new Error(
      `[growthtoolkit] Email enrichment failed with status ${res.status}`
    );
  }

  const body: any = await res.json();
  const taskId = body?.data?.task_id ?? body?.task_id;

  if (!taskId) {
    throw new Error(
      "[growthtoolkit] Email enrichment did not return a task_id"
    );
  }

  const result = await pollTask<Record<string, any>>(taskId);

  return {
    fullName: result?.full_name ?? result?.fullName ?? null,
    company: result?.company ?? result?.company_name ?? null,
    title: result?.title ?? result?.job_title ?? result?.position ?? null,
    linkedinUrl: result?.linkedin_url ?? result?.linkedinUrl ?? null,
    location: result?.location ?? result?.city ?? null,
    phone: result?.phone ?? result?.phone_number ?? null,
  };
}
