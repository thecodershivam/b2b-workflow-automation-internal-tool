import { env } from "../env";
import { countryCodeForLocation, mapPostedWithinDays } from "./countryCode";
import type { ScrapedJob, ScrapeOpts } from "./apifyJobs";

const JSEARCH_HOST = "jsearch.p.rapidapi.com";
const JSEARCH_BASE = `https://${JSEARCH_HOST}`;
const MAX_PAGES = 5;

// How many (role × location) combinations we'll actually fire per scan. Roles
// and locations are each capped first, then the product is capped again so a
// client with many targets can't explode the RapidAPI bill.
const ROLE_CAP = 2;
const LOCATION_CAP = 3;
const MAX_QUERIES = 6;

export function isJSearchConfigured(): boolean {
  return !!env.RAPIDAPI_KEY;
}

// A location is "remote-ish" when it really means anywhere rather than a place.
function isRemoteLocation(loc: string): boolean {
  const l = loc.toLowerCase();
  return l.includes("remote") || l.includes("anywhere") || l.includes("work from home");
}

interface JSearchQuery {
  query: string;
  country: string | null;
  remoteOnly: boolean;
  label: string;
}

// Build the list of JSearch queries from roles × locations. The KEY fix vs the
// old code: the location is embedded in the free-text `query` ("Product Manager
// in Mumbai") AND used to derive a per-query country code, so JSearch actually
// scopes to the city instead of returning country-wide noise. Previously only
// roles[0] + a single country code were sent and every city collapsed to the
// same nationwide result set.
function buildQueries(roles: string[], locations: string[], isGlobal: boolean): JSearchQuery[] {
  const cleanRoles = dedupe(roles).slice(0, ROLE_CAP);
  const baseRoles = cleanRoles.length ? cleanRoles : ["software engineer"];

  // Global / fully-remote clients: search remote jobs per role, no country lock.
  if (isGlobal) {
    return baseRoles.map((r) => ({
      query: r,
      country: null,
      remoteOnly: true,
      label: `${r} · remote`,
    }));
  }

  const cleanLocs = dedupe(locations).slice(0, LOCATION_CAP);
  const queries: JSearchQuery[] = [];
  for (const role of baseRoles) {
    if (cleanLocs.length === 0) {
      queries.push({ query: role, country: null, remoteOnly: false, label: `${role} · any` });
      continue;
    }
    for (const loc of cleanLocs) {
      if (isRemoteLocation(loc)) {
        queries.push({ query: role, country: null, remoteOnly: true, label: `${role} · remote` });
      } else {
        queries.push({
          query: `${role} in ${loc}`,
          country: countryCodeForLocation(loc),
          remoteOnly: false,
          label: `${role} · ${loc}`,
        });
      }
    }
  }
  // De-dupe identical (query,country,remote) tuples then cap the total.
  const uniq = new Map<string, JSearchQuery>();
  for (const q of queries) {
    const key = `${q.query.toLowerCase()}|${q.country ?? ""}|${q.remoteOnly}`;
    if (!uniq.has(key)) uniq.set(key, q);
  }
  return [...uniq.values()].slice(0, MAX_QUERIES);
}

export async function scrapeJSearch(
  roles: string[],
  locations: string[],
  maxJobs: number,
  opts: ScrapeOpts = {},
  postedWithinDays = 30,
): Promise<ScrapedJob[]> {
  if (!isJSearchConfigured()) {
    console.warn("[JSearch] RAPIDAPI_KEY not configured, skipping");
    return [];
  }

  const queries = buildQueries(roles, locations, !!opts.isGlobal);
  // Spread the desired job count across the queries; at least 1 page each.
  const perQuery = Math.max(1, Math.ceil(maxJobs / queries.length));
  const numPages = Math.min(Math.ceil(perQuery / 10), MAX_PAGES);

  console.log(
    `[JSearch] ${queries.length} quer${queries.length === 1 ? "y" : "ies"} ` +
      `(${numPages} page(s) each, target ~${maxJobs}): ` +
      queries.map((q) => `[${q.label}${q.country ? `, country=${q.country}` : ""}${q.remoteOnly ? ", remote" : ""}]`).join(" "),
  );

  const results = await Promise.all(
    queries.map((q) => runOneQuery(q, numPages, postedWithinDays)),
  );

  // Merge + dedupe across queries by company|title|location.
  const seen = new Set<string>();
  const merged: ScrapedJob[] = [];
  for (const jobs of results) {
    for (const job of jobs) {
      const key = `${job.company.toLowerCase().trim()}|${job.jobTitle.toLowerCase().trim()}|${(job.location ?? "").toLowerCase().trim()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(job);
    }
  }
  console.log(`[JSearch] Merged ${merged.length} unique jobs from ${queries.length} queries`);
  return merged.slice(0, maxJobs);
}

async function runOneQuery(
  q: JSearchQuery,
  numPages: number,
  postedWithinDays: number,
): Promise<ScrapedJob[]> {
  const params = new URLSearchParams({
    query: q.query,
    page: "1",
    num_pages: String(numPages),
    date_posted: mapPostedWithinDays(postedWithinDays),
  });
  if (q.country) params.set("country", q.country);
  if (q.remoteOnly) params.set("remote_jobs_only", "true");

  const url = `${JSEARCH_BASE}/search?${params}`;

  try {
    const res = await fetch(url, {
      headers: {
        "Content-Type": "application/json",
        "x-rapidapi-host": JSEARCH_HOST,
        "x-rapidapi-key": env.RAPIDAPI_KEY,
      },
    });

    if (res.status === 429) {
      console.warn(`[JSearch] Rate limited (429) on "${q.label}". Consider upgrading your RapidAPI plan.`);
      return [];
    }
    if (!res.ok) {
      console.error(`[JSearch] HTTP ${res.status} on "${q.label}": ${await res.text().catch(() => "")}`);
      return [];
    }

    const body = (await res.json()) as JSearchResponse;
    if (body.status !== "OK" || !Array.isArray(body.data)) {
      console.warn(`[JSearch] Unexpected response on "${q.label}":`, body.status);
      return [];
    }

    const jobs = body.data.map(mapToScrapedJob);
    console.log(`[JSearch]   "${q.label}" → ${jobs.length} jobs`);
    return jobs;
  } catch (e) {
    console.error(`[JSearch] Failed on "${q.label}":`, (e as Error).message);
    return [];
  }
}

function dedupe(arr: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of arr) {
    const t = s.trim();
    const k = t.toLowerCase();
    if (t && !seen.has(k)) {
      seen.add(k);
      out.push(t);
    }
  }
  return out;
}

function mapToScrapedJob(j: JSearchJob): ScrapedJob {
  return {
    jobTitle: j.job_title ?? "Untitled",
    company: j.employer_name ?? "Unknown",
    location: j.job_location ?? null,
    jobUrl: j.job_apply_link ?? j.job_google_link ?? null,
    jobDescription: j.job_description ? j.job_description.slice(0, 2000) : null,
    salaryRange: buildSalaryString(j),
    postedAt: j.job_posted_at ?? null,
    source: "jsearch",
  };
}

function buildSalaryString(j: JSearchJob): string | null {
  if (j.job_salary_string) return j.job_salary_string;
  if (j.job_min_salary != null && j.job_max_salary != null) {
    const period = j.job_salary_period ?? "year";
    return `${j.job_min_salary.toLocaleString()}–${j.job_max_salary.toLocaleString()} / ${period}`;
  }
  return null;
}

interface JSearchResponse {
  status: string;
  data: JSearchJob[];
}

interface JSearchJob {
  job_id?: string;
  job_title?: string;
  employer_name?: string;
  employer_logo?: string;
  employer_website?: string;
  job_publisher?: string;
  job_employment_type?: string;
  job_apply_link?: string;
  job_google_link?: string;
  job_description?: string;
  job_is_remote?: boolean;
  job_posted_at?: string;
  job_posted_at_timestamp?: number;
  job_location?: string;
  job_city?: string;
  job_state?: string;
  job_country?: string;
  job_salary_string?: string | null;
  job_min_salary?: number | null;
  job_max_salary?: number | null;
  job_salary_period?: string | null;
}
