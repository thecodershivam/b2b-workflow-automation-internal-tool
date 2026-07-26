import * as cheerio from "cheerio";
import { env } from "../env";
import { runActor, ApifyApprovalRequiredError } from "./apify";
import { exactPhrase, getLinkedInExpRange } from "./searchQuery";
import { isIndiaLocation } from "./countryCode";

// ---------------------------------------------------------------------------
// Shared interfaces (same as scraperapi.ts — drop-in replacement)
// ---------------------------------------------------------------------------

export interface ScrapeOpts {
  exactPhrase?: boolean;
  minYears?: number | null;
  maxYears?: number | null;
  isGlobal?: boolean;
}

export interface ScrapedJob {
  jobTitle: string;
  company: string;
  location: string | null;
  jobUrl: string | null;
  jobDescription: string | null;
  salaryRange: string | null;
  postedAt: string | null;
  source: string;
}

// ---------------------------------------------------------------------------
// Location helpers
// ---------------------------------------------------------------------------

const GLOBAL_HINTS = [
  "remote", "global", "anywhere", "worldwide", "us", "usa", "united states",
  "uk", "united kingdom", "europe", "eu", "canada", "australia", "singapore",
  "germany", "netherlands", "uae", "dubai",
];
const INDIA_LOC_HINTS = [
  "india", "bengaluru", "bangalore", "mumbai", "delhi", "ncr", "gurgaon",
  "gurugram", "noida", "hyderabad", "chennai", "pune", "kolkata", "ahmedabad",
  "jaipur", "kochi", "trivandrum", "indore", "lucknow", "chandigarh",
  "surat", "vadodara", "nagpur", "coimbatore", "thiruvananthapuram",
];

export function isGlobalRemoteClient(
  locations: string[],
  workMode: string | null | undefined,
): boolean {
  const locs = locations.map((l) => l.toLowerCase().trim());
  // Remote intent comes from workMode OR from an explicit "Remote"/"Anywhere"
  // entry in the target locations (a client can want remote work while leaving
  // workMode as "any").
  const explicitRemote = locs.some(
    (l) => l.includes("remote") || l.includes("anywhere") || l.includes("worldwide"),
  );
  const wantsRemote = (workMode ?? "any").toLowerCase() === "remote" || explicitRemote;
  const hasGlobalLoc = locs.some((l) => GLOBAL_HINTS.some((h) => l.includes(h)));
  const hasOnlyIndiaLocs =
    locs.length > 0 && locs.every((l) => INDIA_LOC_HINTS.some((h) => l.includes(h)));
  // Global only when they want remote AND aren't pinned to Indian cities. An
  // India-only client who wants remote is handled by the normal per-city path.
  return wantsRemote && (hasGlobalLoc || !hasOnlyIndiaLocs);
}

// ---------------------------------------------------------------------------
// Configuration checks
// ---------------------------------------------------------------------------

export function isApifyJobsConfigured(): boolean {
  return !!env.APIFY_API_KEY;
}

/** Backward-compatible alias */
export const isScraperApiConfigured = isApifyJobsConfigured;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

// ---------------------------------------------------------------------------
// Configurable actor IDs
// ---------------------------------------------------------------------------

const LINKEDIN_ACTOR =
  process.env.APIFY_LINKEDIN_JOBS_ACTOR ?? "valig~linkedin-jobs-scraper";
const INDEED_ACTOR =
  process.env.APIFY_INDEED_ACTOR ?? "misceres~indeed-scraper";
const GLASSDOOR_ACTOR =
  process.env.APIFY_GLASSDOOR_ACTOR ?? "valig~glassdoor-jobs-scraper";
const NAUKRI_ACTOR =
  process.env.APIFY_NAUKRI_ACTOR ?? "memo23~naukri-scraper";
const WELLFOUND_ACTOR =
  process.env.APIFY_WELLFOUND_ACTOR ?? "kawsar~wellfound-scraper";
const INTERNSHALA_ACTOR =
  process.env.APIFY_INTERNSHALA_ACTOR ?? "solidcode~internshala-scraper";

/** Default memory (MB) for job scraper actor runs. */
const ACTOR_MEMORY = 512;
/** Default timeout (seconds) for job scraper actor runs. */
const ACTOR_TIMEOUT = 300;

// ---------------------------------------------------------------------------
// 1. LinkedIn
// ---------------------------------------------------------------------------

export async function scrapeLinkedin(
  roles: string[],
  locations: string[],
  maxJobs: number,
  yearsExperience?: number | null,
  opts: ScrapeOpts = {},
): Promise<ScrapedJob[]> {
  try {
    const rawRole = roles[0] ?? "Software Engineer";
    const role = opts.exactPhrase ? exactPhrase(rawRole) : rawRole;

    // Build experience level array from the LinkedIn band string
    const expBands = (
      opts.minYears != null || opts.maxYears != null
        ? getLinkedInExpRange(opts.minYears, opts.maxYears)
        : getLinkedInExpRange(yearsExperience, yearsExperience)
    )
      .split(",")
      .map(Number);

    const input: Record<string, unknown> = {
      title: role,
      datePosted: "r2592000",
      experienceLevel: expBands,
      limit: maxJobs,
    };

    if (opts.isGlobal) {
      input.location = "Remote";
      input.remote = [2];
    } else {
      const loc = locations[0] ?? "India";
      // Only append ", India" when the target is actually an Indian location —
      // an international target (e.g. "Singapore", "Dubai") must NOT be forced
      // into India's job market the way the old hardcoded suffix did.
      input.location = isIndiaLocation(loc) || /india/i.test(loc) ? `${loc}, India` : loc;
    }

    const items = await runActor<Record<string, unknown>>(
      LINKEDIN_ACTOR,
      input,
      ACTOR_TIMEOUT,
      ACTOR_MEMORY,
    );

    const jobs: ScrapedJob[] = items
      .map((item): ScrapedJob | null => {
        const title = String(item.title ?? "").trim();
        const company = String(item.companyName ?? "").trim();
        if (!title || !company) return null;
        return {
          jobTitle: title,
          company,
          location: item.location ? String(item.location) : null,
          jobUrl: item.url ? String(item.url) : null,
          jobDescription: (String(item.description ?? "")).slice(0, 2000) || null,
          salaryRange: item.salary ? String(item.salary) : null,
          postedAt: item.postedDate
            ? String(item.postedDate)
            : item.postedTimeAgo
              ? String(item.postedTimeAgo)
              : null,
          source: "linkedin",
        };
      })
      .filter((j): j is ScrapedJob => j !== null)
      .slice(0, maxJobs);

    console.log(`[Apify] LinkedIn: got ${jobs.length} jobs`);
    return jobs;
  } catch (err) {
    if (err instanceof ApifyApprovalRequiredError) throw err;
    console.error(
      `[Apify] LinkedIn scrape failed:`,
      err instanceof Error ? err.message : err,
    );
    return [];
  }
}

// ---------------------------------------------------------------------------
// 2. Indeed
// ---------------------------------------------------------------------------

export async function scrapeIndeed(
  roles: string[],
  locations: string[],
  maxItems: number,
  opts: ScrapeOpts = {},
): Promise<ScrapedJob[]> {
  try {
    const rawRole = roles[0] ?? "Software Engineer";
    const role = opts.exactPhrase ? exactPhrase(rawRole) : rawRole;

    const input: Record<string, unknown> = {
      position: role,
      maxItems,
      saveOnlyUniqueItems: true,
    };

    if (opts.isGlobal) {
      input.country = "US";
      input.location = "Remote";
    } else {
      input.country = "IN";
      input.location = locations[0] ?? "India";
    }

    const items = await runActor<Record<string, unknown>>(
      INDEED_ACTOR,
      input,
      ACTOR_TIMEOUT,
      ACTOR_MEMORY,
    );

    const jobs: ScrapedJob[] = items
      .map((item): ScrapedJob | null => {
        const title = String(item.positionName ?? "").trim();
        const company = String(item.company ?? "").trim();
        if (!title || !company) return null;
        return {
          jobTitle: title,
          company,
          location: item.location ? String(item.location) : null,
          jobUrl: item.url ? String(item.url) : null,
          jobDescription: (String(item.description ?? "")).slice(0, 2000) || null,
          salaryRange: item.salary ? String(item.salary) : null,
          postedAt: item.postedAt ? String(item.postedAt) : null,
          source: "indeed",
        };
      })
      .filter((j): j is ScrapedJob => j !== null)
      .slice(0, maxItems);

    console.log(`[Apify] Indeed: got ${jobs.length} jobs`);
    return jobs;
  } catch (err) {
    if (err instanceof ApifyApprovalRequiredError) throw err;
    console.error(
      `[Apify] Indeed scrape failed:`,
      err instanceof Error ? err.message : err,
    );
    return [];
  }
}

// ---------------------------------------------------------------------------
// 3. Glassdoor
// ---------------------------------------------------------------------------

export async function scrapeGlassdoor(
  roles: string[],
  locations: string[],
  maxItems: number,
  opts: ScrapeOpts = {},
): Promise<ScrapedJob[]> {
  try {
    const rawRole = roles[0] ?? "Software Engineer";
    const role = opts.exactPhrase ? exactPhrase(rawRole) : rawRole;

    const input: Record<string, unknown> = {
      keywords: role,
      daysOld: 30,
      limit: maxItems,
    };

    if (opts.isGlobal) {
      input.location = "Remote";
    } else {
      input.location = locations[0] ?? "India";
    }

    const items = await runActor<Record<string, unknown>>(
      GLASSDOOR_ACTOR,
      input,
      ACTOR_TIMEOUT,
      ACTOR_MEMORY,
    );

    const jobs: ScrapedJob[] = items
      .map((item): ScrapedJob | null => {
        const title = String(item.title ?? "").trim();
        const employer = item.employer as Record<string, unknown> | undefined;
        const company = String(employer?.name ?? "").trim();
        if (!title || !company) return null;

        const locationObj = item.location as Record<string, unknown> | undefined;
        const locName = locationObj?.name ? String(locationObj.name) : null;

        // Format salary from pay object
        let salaryRange: string | null = null;
        const pay = item.pay as Record<string, unknown> | undefined;
        if (pay && (pay.min != null || pay.max != null)) {
          const parts = [
            pay.currency ? String(pay.currency) : "",
            `${pay.min ?? ""}-${pay.max ?? ""}`,
            pay.period ? String(pay.period) : "",
          ];
          const formatted = parts.join(" ").trim();
          salaryRange = formatted || null;
        }

        // Format description - strip HTML
        let description: string | null = null;
        if (item.description) {
          description = stripHtml(String(item.description)).slice(0, 2000) || null;
        }

        return {
          jobTitle: title,
          company,
          location: locName,
          jobUrl: item.url
            ? String(item.url)
            : item.seoUrl
              ? String(item.seoUrl)
              : null,
          jobDescription: description,
          salaryRange,
          postedAt:
            item.ageInDays != null ? `${item.ageInDays} days ago` : null,
          source: "glassdoor",
        };
      })
      .filter((j): j is ScrapedJob => j !== null)
      .slice(0, maxItems);

    console.log(`[Apify] Glassdoor: got ${jobs.length} jobs`);
    return jobs;
  } catch (err) {
    if (err instanceof ApifyApprovalRequiredError) throw err;
    console.error(
      `[Apify] Glassdoor scrape failed:`,
      err instanceof Error ? err.message : err,
    );
    return [];
  }
}

// ---------------------------------------------------------------------------
// 4. Naukri (India-only)
// ---------------------------------------------------------------------------

export async function scrapeNaukri(
  roles: string[],
  locations: string[],
  maxItems: number,
  yearsExperience?: number | null,
  opts: ScrapeOpts = {},
): Promise<ScrapedJob[]> {
  if (opts.isGlobal) return [];

  try {
    const rawRole = roles[0] ?? "Software Engineer";
    const role = opts.exactPhrase ? exactPhrase(rawRole) : rawRole;

    const expValue = opts.minYears ?? yearsExperience ?? 0;

    const input: Record<string, unknown> = {
      searchQuery: role,
      location: locations[0] ?? "India",
      maximumJobs: maxItems,
      experienceLevel: typeof expValue === "number" ? Math.floor(expValue) : 0,
      platform: "naukri",
    };

    const items = await runActor<Record<string, unknown>>(
      NAUKRI_ACTOR,
      input,
      ACTOR_TIMEOUT,
      ACTOR_MEMORY,
    );

    const jobs: ScrapedJob[] = items
      .map((item): ScrapedJob | null => {
        const title = String(item.title ?? "").trim();
        const companyDetail = item.companyDetail as
          | Record<string, unknown>
          | undefined;
        const company = String(
          companyDetail?.name ?? item.companyName ?? "",
        ).trim();
        if (!title || !company) return null;

        // Location can be an array or a string
        let loc: string | null = null;
        if (Array.isArray(item.locations)) {
          loc = (item.locations as string[]).join(", ") || null;
        } else if (item.location) {
          loc = String(item.location);
        }

        // Build job URL
        let jobUrl: string | null = null;
        if (item.staticUrl) {
          const url = String(item.staticUrl);
          jobUrl = url.startsWith("http")
            ? url
            : `https://www.naukri.com${url}`;
        }

        return {
          jobTitle: title,
          company,
          location: loc,
          jobUrl,
          jobDescription:
            (String(item.shortDescription ?? item.description ?? "")).slice(
              0,
              2000,
            ) || null,
          salaryRange: item.salary
            ? String(item.salary)
            : item.experienceText
              ? String(item.experienceText)
              : null,
          postedAt: item.createdDate ? String(item.createdDate) : null,
          source: "naukri",
        };
      })
      .filter((j): j is ScrapedJob => j !== null)
      .slice(0, maxItems);

    console.log(`[Apify] Naukri: got ${jobs.length} jobs`);
    return jobs;
  } catch (err) {
    if (err instanceof ApifyApprovalRequiredError) throw err;
    console.error(
      `[Apify] Naukri scrape failed:`,
      err instanceof Error ? err.message : err,
    );
    return [];
  }
}

// ---------------------------------------------------------------------------
// 5. Wellfound
// ---------------------------------------------------------------------------

export async function scrapeWellfound(
  roles: string[],
  locations: string[],
  maxItems: number,
  opts: ScrapeOpts = {},
): Promise<ScrapedJob[]> {
  try {
    const rawRole = roles[0] ?? "Software Engineer";
    const roleSlug = rawRole.toLowerCase().replace(/\s+/g, "-");

    let locationSlug: string;
    if (opts.isGlobal) {
      locationSlug = "remote";
    } else {
      const loc = locations[0] ?? "India";
      locationSlug = loc.toLowerCase().replace(/\s+/g, "-");
    }

    const input: Record<string, unknown> = {
      role: roleSlug,
      location: locationSlug,
      maxItems,
    };

    const items = await runActor<Record<string, unknown>>(
      WELLFOUND_ACTOR,
      input,
      ACTOR_TIMEOUT,
      ACTOR_MEMORY,
    );

    const jobs: ScrapedJob[] = items
      .map((item): ScrapedJob | null => {
        const title = String(item.jobTitle ?? "").trim();
        const company = String(item.companyName ?? "").trim();
        if (!title || !company) return null;

        // Location can be an array or a string
        let loc: string | null = null;
        if (Array.isArray(item.locationNames)) {
          loc = (item.locationNames as string[]).join(", ") || null;
        } else if (item.location) {
          loc = String(item.location);
        }

        // Build job URL
        let jobUrl: string | null = null;
        if (item.jobUrl) {
          const url = String(item.jobUrl);
          jobUrl = url.startsWith("http") ? url : `https://wellfound.com${url}`;
        }

        return {
          jobTitle: title,
          company,
          location: loc,
          jobUrl,
          jobDescription:
            (String(item.jobDescription ?? "")).slice(0, 2000) || null,
          salaryRange: item.compensation
            ? String(item.compensation)
            : null,
          postedAt: item.postedAt ? String(item.postedAt) : null,
          source: "wellfound",
        };
      })
      .filter((j): j is ScrapedJob => j !== null)
      .slice(0, maxItems);

    console.log(`[Apify] Wellfound: got ${jobs.length} jobs`);
    return jobs;
  } catch (err) {
    if (err instanceof ApifyApprovalRequiredError) throw err;
    console.error(
      `[Apify] Wellfound scrape failed:`,
      err instanceof Error ? err.message : err,
    );
    return [];
  }
}

// ---------------------------------------------------------------------------
// 6. Internshala (India-only)
// ---------------------------------------------------------------------------

export async function scrapeInternshala(
  roles: string[],
  locations: string[],
  maxItems: number,
  opts: ScrapeOpts = {},
): Promise<ScrapedJob[]> {
  if (opts.isGlobal) return [];

  try {
    const rawRole = roles[0] ?? "Software Engineer";

    const input: Record<string, unknown> = {
      mode: "jobs",
      category: rawRole,
      location: locations[0] ?? "",
      maxResults: maxItems,
      includeDetails: true,
    };

    const items = await runActor<Record<string, unknown>>(
      INTERNSHALA_ACTOR,
      input,
      ACTOR_TIMEOUT,
      ACTOR_MEMORY,
    );

    const jobs: ScrapedJob[] = items
      .map((item): ScrapedJob | null => {
        const title = String(item.title ?? "").trim();
        const company = String(item.company ?? "").trim();
        if (!title || !company) return null;

        // Location can be an array
        let loc: string | null = null;
        if (Array.isArray(item.locations)) {
          loc = (item.locations as string[]).join(", ") || null;
        }

        // Build job URL
        const jobUrl = item.url
          ? String(item.url)
          : item.applyUrl
            ? String(item.applyUrl)
            : null;

        // Salary from nested object
        const salaryObj = item.salary as Record<string, unknown> | undefined;
        const salaryRange = salaryObj?.raw
          ? String(salaryObj.raw)
          : null;

        return {
          jobTitle: title,
          company,
          location: loc,
          jobUrl,
          jobDescription:
            (String(item.description ?? "")).slice(0, 2000) || null,
          salaryRange,
          postedAt: item.postedAt
            ? String(item.postedAt)
            : item.postedAtIso
              ? String(item.postedAtIso)
              : null,
          source: "internshala",
        };
      })
      .filter((j): j is ScrapedJob => j !== null)
      .slice(0, maxItems);

    console.log(`[Apify] Internshala: got ${jobs.length} jobs`);
    return jobs;
  } catch (err) {
    if (err instanceof ApifyApprovalRequiredError) throw err;
    console.error(
      `[Apify] Internshala scrape failed:`,
      err instanceof Error ? err.message : err,
    );
    return [];
  }
}

// ---------------------------------------------------------------------------
// 7. RemoteOK (direct JSON API, no Apify)
// ---------------------------------------------------------------------------

export async function scrapeRemoteOK(
  roles: string[],
  maxItems: number,
  opts: ScrapeOpts = {},
): Promise<ScrapedJob[]> {
  try {
    const rawRole = roles[0] ?? "Software Engineer";
    const role = opts.exactPhrase ? exactPhrase(rawRole) : rawRole;

    const res = await fetch("https://remoteok.com/api", {
      signal: AbortSignal.timeout(30_000),
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; JobSearchBot/1.0)",
      },
    });

    if (!res.ok) {
      console.warn(`[Apify] RemoteOK: HTTP ${res.status}`);
      return [];
    }

    const text = await res.text();
    let data: Record<string, unknown>[];

    try {
      data = JSON.parse(text) as Record<string, unknown>[];
    } catch {
      // RemoteOK sometimes serves HTML instead of JSON -- parse HTML fallback
      const $ = cheerio.load(text);
      const jobs: ScrapedJob[] = [];
      const rows = $("tr.job, tr[data-slug]").toArray();

      for (const row of rows.slice(0, maxItems)) {
        try {
          const $r = $(row);
          const title = $r
            .find("h2[itemprop='title'], td.company h2")
            .first()
            .text()
            .trim();
          const company = $r
            .find("h3[itemprop='name'], td.company h3")
            .first()
            .text()
            .trim();
          if (!title || !company) continue;

          const url = $r
            .find("a[href*='/remote-jobs/']")
            .first()
            .attr("href");
          const tags = $r
            .find(".tag")
            .toArray()
            .map((t) => $(t).text().trim())
            .join(", ");
          const salary =
            $r
              .find(".salary, [class*='salary']")
              .first()
              .text()
              .trim() || null;

          jobs.push({
            jobTitle: title,
            company,
            location: "Remote",
            jobUrl: url ? `https://remoteok.com${url}` : null,
            jobDescription: tags ? `Tags: ${tags}` : null,
            salaryRange: salary,
            postedAt:
              $r.find("time, td.time").first().attr("datetime") || null,
            source: "remoteok",
          });
        } catch {
          /* skip malformed row */
        }
      }

      console.log(`[Apify] RemoteOK: got ${jobs.length} jobs (HTML fallback)`);
      return jobs;
    }

    // JSON API response: first item is metadata, rest are jobs
    const roleLower = role.toLowerCase().replace(/"/g, "");
    const roleTokens = roleLower.split(/\s+/);

    const jobs = data
      .slice(1) // skip metadata
      .filter((item) => {
        if (!item.position && !item.title) return false;
        const text =
          `${item.position ?? ""} ${item.company ?? ""} ${
            Array.isArray(item.tags)
              ? (item.tags as string[]).join(" ")
              : ""
          }`.toLowerCase();
        return roleTokens.some((t) => text.includes(t));
      })
      .slice(0, maxItems)
      .map((item): ScrapedJob => {
        const tags = Array.isArray(item.tags)
          ? (item.tags as string[]).join(", ")
          : "";
        return {
          jobTitle: String(item.position ?? item.title ?? "").trim(),
          company: String(item.company ?? "").trim(),
          location: "Remote",
          jobUrl: item.url
            ? String(item.url)
            : item.slug
              ? `https://remoteok.com/remote-jobs/${item.slug}`
              : null,
          jobDescription:
            [
              item.description
                ? stripHtml(String(item.description))
                : "",
              tags ? `Tags: ${tags}` : "",
            ]
              .filter(Boolean)
              .join("\n")
              .slice(0, 2000) || null,
          salaryRange: item.salary ? String(item.salary) : null,
          postedAt: item.date ? String(item.date) : null,
          source: "remoteok",
        };
      });

    console.log(`[Apify] RemoteOK: got ${jobs.length} jobs`);
    return jobs;
  } catch (err) {
    console.error(
      `[Apify] RemoteOK scrape failed:`,
      err instanceof Error ? err.message : err,
    );
    return [];
  }
}

