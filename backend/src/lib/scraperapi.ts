import * as cheerio from "cheerio";
import { env } from "../env";
import { exactPhrase, getLinkedInExpLevel, getLinkedInExpRange } from "./searchQuery";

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
  const wantsRemote = (workMode ?? "any").toLowerCase() === "remote";
  const hasGlobalLoc = locs.some((l) => GLOBAL_HINTS.some((h) => l.includes(h)));
  const hasOnlyIndiaLocs =
    locs.length > 0 && locs.every((l) => INDIA_LOC_HINTS.some((h) => l.includes(h)));
  return wantsRemote && (hasGlobalLoc || (!hasOnlyIndiaLocs && locs.length === 0));
}

export function isScraperApiConfigured(): boolean {
  return !!env.SCRAPER_API_KEY;
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 2000);
}

// ---------------------------------------------------------------------------
// Concurrency semaphore — limits parallel ScraperAPI calls
// ---------------------------------------------------------------------------
const MAX_CONCURRENT = Number(process.env.SCRAPER_API_CONCURRENCY ?? "5");

class Semaphore {
  private running = 0;
  private queue: (() => void)[] = [];
  constructor(private max: number) {}

  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.running >= this.max) {
      await new Promise<void>((resolve) => this.queue.push(resolve));
    }
    this.running++;
    try {
      return await fn();
    } finally {
      this.running--;
      this.queue.shift()?.();
    }
  }
}

const sem = new Semaphore(MAX_CONCURRENT);

// ---------------------------------------------------------------------------
// Core fetch layer
// ---------------------------------------------------------------------------
async function fetchWithRetry(
  url: string,
  retries: number,
  timeoutMs = 120_000,
): Promise<Response> {
  let lastErr: Error | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.status === 429 && attempt < retries) {
        console.warn(`[ScraperAPI] HTTP 429 rate-limited on attempt ${attempt}, retrying...`);
        await sleep(Math.pow(4, attempt + 1) * 1000);
        continue;
      }
      if (res.status === 401 || res.status === 403) {
        throw new Error(`ScraperAPI auth error (HTTP ${res.status})`);
      }
      if (!res.ok && attempt < retries) {
        console.warn(`[ScraperAPI] HTTP ${res.status} on attempt ${attempt}, retrying...`);
        await sleep(Math.pow(2, attempt + 1) * 1000);
        continue;
      }
      if (!res.ok) {
        console.warn(`[ScraperAPI] Final response: HTTP ${res.status}`);
      }
      return res;
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e));
      if (lastErr.message.includes("auth error")) throw lastErr;
      if (attempt < retries) await sleep(Math.pow(2, attempt + 1) * 1000);
    }
  }
  throw lastErr ?? new Error("ScraperAPI fetch failed");
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchPage(
  targetUrl: string,
  opts?: { render?: boolean; premium?: boolean; countryCode?: string },
): Promise<string> {
  console.log(`[ScraperAPI] Fetching: ${targetUrl.slice(0, 100)}...`);
  return sem.run(async () => {
    const params = new URLSearchParams({
      api_key: env.SCRAPER_API_KEY,
      url: targetUrl,
    });
    if (opts?.render) params.set("render", "true");
    if (opts?.premium) params.set("premium", "true");
    if (opts?.countryCode) params.set("country_code", opts.countryCode);

    const res = await fetchWithRetry(
      `https://api.scraperapi.com?${params}`,
      2,
    );
    return res.text();
  });
}

async function fetchStructuredGoogleJobs(
  query: string,
  num = 50,
): Promise<Record<string, unknown>> {
  return sem.run(async () => {
    const params = new URLSearchParams({
      api_key: env.SCRAPER_API_KEY,
      query,
      num: String(num),
    });
    const res = await fetchWithRetry(
      `https://api.scraperapi.com/structured/google/jobs?${params}`,
      2,
    );
    return res.json() as Promise<Record<string, unknown>>;
  });
}

// ---------------------------------------------------------------------------
// Auth-wall detection
// ---------------------------------------------------------------------------
function isLinkedInAuthWall(html: string): boolean {
  return html.includes("session_redirect") || html.includes("authwall") || html.includes("uas/login");
}

function isGlassdoorAuthWall(html: string): boolean {
  return html.includes("hardsellOverlay") || html.includes("LoginModal") || html.includes("sign-in");
}

// ---------------------------------------------------------------------------
// Platform scrapers
// ---------------------------------------------------------------------------

export async function scrapeLinkedin(
  roles: string[],
  locations: string[],
  maxJobs: number,
  yearsExperience?: number | null,
  opts: ScrapeOpts = {},
): Promise<ScrapedJob[]> {
  const rawRole = roles[0] ?? "Software Engineer";
  const role = opts.exactPhrase ? exactPhrase(rawRole) : rawRole;

  const expLevel =
    opts.minYears != null || opts.maxYears != null
      ? getLinkedInExpRange(opts.minYears, opts.maxYears)
      : getLinkedInExpLevel(yearsExperience);

  const buildUrl = (geo: string, remote: boolean) => {
    const base = `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(role)}&location=${encodeURIComponent(geo)}&f_TPR=r2592000&f_E=${expLevel}`;
    return remote ? `${base}&f_WT=2` : base;
  };

  let htmlPages: string[];

  if (opts.isGlobal) {
    const geoTargets = ["Remote", "United States", "United Kingdom", "Europe"];
    htmlPages = await Promise.all(
      geoTargets.map((geo) =>
        fetchPage(buildUrl(geo, true), { render: true, premium: true }).catch((err) => {
          console.warn(`[ScraperAPI] LinkedIn (${geo}) fetch failed:`, err instanceof Error ? err.message : err);
          return "";
        }),
      ),
    );
  } else {
    const location = (locations[0] ?? "India") + ", India";
    const html = await fetchPage(buildUrl(location, false), { render: true, premium: true }).catch((err) => {
      console.warn(`[ScraperAPI] LinkedIn fetch failed:`, err instanceof Error ? err.message : err);
      return "";
    });
    htmlPages = [html];
  }

  const jobs: ScrapedJob[] = [];

  for (const html of htmlPages) {
    if (!html || isLinkedInAuthWall(html)) {
      if (html) console.warn("[ScraperAPI] LinkedIn returned auth wall — skipping page");
      continue;
    }

    console.log(`[ScraperAPI] LinkedIn: fetched ${html.length} bytes`);
    const $ = cheerio.load(html);

    // LinkedIn guest job search uses base-card or job-search-card classes
    const cards = $(".base-card, .base-search-card, .job-search-card, .jobs-search__results-list > li").toArray();

    for (const card of cards.slice(0, maxJobs)) {
      try {
        const $c = $(card);
        const title = (
          $c.find(".base-search-card__title, .base-card__full-link, h3.base-search-card__title").first().text() ||
          $c.find("h3, h4").first().text()
        ).trim();

        const company = (
          $c.find(".base-search-card__subtitle, .base-search-card__subtitle a, h4.base-search-card__subtitle").first().text() ||
          $c.find("a[data-tracking-control-name*='company']").text()
        ).trim();

        if (!title || !company) continue;

        const loc = (
          $c.find(".job-search-card__location, .base-search-card__metadata span").first().text()
        ).trim() || null;

        const url =
          $c.find("a.base-card__full-link, a[data-tracking-control-name*='job']").attr("href") ||
          $c.find("a").first().attr("href") || null;

        const dateEl = $c.find("time");
        const postedAt = dateEl.attr("datetime") || dateEl.text().trim() || null;

        jobs.push({
          jobTitle: title,
          company,
          location: loc,
          jobUrl: url,
          jobDescription: null,
          salaryRange: null,
          postedAt,
          source: "linkedin",
        });
      } catch { /* skip malformed card */ }
    }
  }

  if (jobs.length === 0 && htmlPages.some((h) => h.length > 200)) {
    const totalBytes = htmlPages.reduce((s, h) => s + h.length, 0);
    const preview = htmlPages.find((h) => h.length > 0)?.slice(0, 500) ?? "";
    console.warn(`[ScraperAPI] 0 LinkedIn jobs parsed from ${totalBytes} bytes. Selectors may need update. HTML preview: ${preview}`);
  }

  return jobs.slice(0, maxJobs);
}

export async function scrapeNaukri(
  roles: string[],
  locations: string[],
  maxItems: number,
  yearsExperience?: number | null,
  opts: ScrapeOpts = {},
): Promise<ScrapedJob[]> {
  if (opts.isGlobal) return [];

  const rawRole = roles[0] ?? "Software Engineer";
  const role = opts.exactPhrase ? exactPhrase(rawRole) : rawRole;
  const location = locations[0] ?? "India";
  const slug = rawRole.toLowerCase().replace(/\s+/g, "-");
  const locSlug = location.toLowerCase().replace(/\s+/g, "-");

  let searchUrl = `https://www.naukri.com/${slug}-jobs-in-${locSlug}?k=${encodeURIComponent(role)}&l=${encodeURIComponent(location)}&jobAge=30`;
  const expValue = opts.minYears != null ? opts.minYears : yearsExperience;
  if (typeof expValue === "number" && expValue > 0) {
    searchUrl += `&experience=${expValue}`;
  }

  const html = await fetchPage(searchUrl, { render: true, countryCode: "in" }).catch((err) => {
    console.warn(`[ScraperAPI] Naukri fetch failed:`, err instanceof Error ? err.message : err);
    return "";
  });
  if (!html) return [];

  console.log(`[ScraperAPI] Naukri: fetched ${html.length} bytes`);
  const $ = cheerio.load(html);
  const jobs: ScrapedJob[] = [];

  const cards = $(".srp-jobtuple-wrapper, .cust-job-tuple, [class*='jobTuple'], article.jobTuple").toArray();

  for (const card of cards.slice(0, maxItems)) {
    try {
      const $c = $(card);
      const title = (
        $c.find(".title, a.title, .row1 .heading a, .info h2 a").first().text()
      ).trim();
      const company = (
        $c.find(".comp-name, .subTitle .ellipsis, .companyInfo a, .row2 .comp-name").first().text()
      ).trim();

      if (!title || !company) continue;

      const loc = (
        $c.find(".locWdth, .location .ellipsis, .row3 .location, .loc-wrap .ellipsis").first().text()
      ).trim() || location;

      const url = $c.find("a.title, .info h2 a, a[href*='naukri.com']").first().attr("href") || null;
      const salary = $c.find(".sal-wrap .salary, .row4 .salary, .sal").first().text().trim() || null;
      const experience = $c.find(".exp-wrap .expwdth, .row4 .experience, .exp").first().text().trim();
      const desc = $c.find(".job-description, .desc, .row5").first().text().trim();

      jobs.push({
        jobTitle: title,
        company,
        location: loc,
        jobUrl: url,
        jobDescription: [desc, experience ? `Experience: ${experience}` : ""].filter(Boolean).join("\n").slice(0, 2000) || null,
        salaryRange: salary,
        postedAt: $c.find(".job-post-day, .type .freshness, .date").first().text().trim() || null,
        source: "naukri",
      });
    } catch { /* skip */ }
  }

  if (jobs.length === 0 && html.length > 200) {
    console.warn(`[ScraperAPI] 0 Naukri jobs parsed from ${html.length} bytes. Selectors may need update. HTML preview: ${html.slice(0, 500)}`);
  }

  return jobs;
}

export async function scrapeIndeed(
  roles: string[],
  locations: string[],
  maxItems: number,
  opts: ScrapeOpts = {},
): Promise<ScrapedJob[]> {
  const rawRole = roles[0] ?? "Software Engineer";
  const role = opts.exactPhrase ? exactPhrase(rawRole) : rawRole;

  const domain = opts.isGlobal ? "www.indeed.com" : "in.indeed.com";
  const location = opts.isGlobal ? "Remote" : (locations[0] ?? "India");
  const cc = opts.isGlobal ? "us" : "in";

  const searchUrl = `https://${domain}/jobs?q=${encodeURIComponent(role)}&l=${encodeURIComponent(location)}&fromage=30`;
  const html = await fetchPage(searchUrl, { render: true, premium: true, countryCode: cc }).catch((err) => {
    console.warn(`[ScraperAPI] Indeed fetch failed:`, err instanceof Error ? err.message : err);
    return "";
  });
  if (!html) return [];

  console.log(`[ScraperAPI] Indeed: fetched ${html.length} bytes`);
  const $ = cheerio.load(html);
  const jobs: ScrapedJob[] = [];

  const cards = $(".job_seen_beacon, .resultContent, .result, [data-jk], .tapItem").toArray();

  for (const card of cards.slice(0, maxItems)) {
    try {
      const $c = $(card);
      const title = (
        $c.find(".jobTitle span[title], .jobTitle a, h2.jobTitle span, h2 a").first().text() ||
        $c.find("h2").first().text()
      ).trim();
      const company = (
        $c.find("[data-testid='company-name'], .companyName, .company_location .companyName, span.companyName").first().text()
      ).trim();

      if (!title || !company) continue;

      const loc = (
        $c.find("[data-testid='text-location'], .companyLocation, .company_location .companyLocation").first().text()
      ).trim() || location;

      const jobId = $c.closest("[data-jk]").attr("data-jk") || $c.attr("data-jk");
      const url = jobId ? `https://${domain}/viewjob?jk=${jobId}` : ($c.find("a").first().attr("href") || null);

      const snippet = $c.find(".job-snippet, .underShelfFooter, .heading6, .metadata").text().trim();
      const salary = $c.find(".salary-snippet-container, .metadata .attribute_snippet, .salaryOnly").first().text().trim() || null;
      const date = $c.find(".date, .myJobsState, span.visually-hidden").first().text().trim() || null;

      jobs.push({
        jobTitle: title,
        company,
        location: loc,
        jobUrl: url ? (url.startsWith("http") ? url : `https://${domain}${url}`) : null,
        jobDescription: snippet.slice(0, 2000) || null,
        salaryRange: salary,
        postedAt: date,
        source: "indeed",
      });
    } catch { /* skip */ }
  }

  if (jobs.length === 0 && html.length > 200) {
    console.warn(`[ScraperAPI] 0 Indeed jobs parsed from ${html.length} bytes. Selectors may need update. HTML preview: ${html.slice(0, 500)}`);
  }

  return jobs;
}

export async function scrapeGoogleJobs(
  roles: string[],
  locations: string[],
  maxItems: number,
  opts: ScrapeOpts = {},
): Promise<ScrapedJob[]> {
  const role = roles[0] ?? "Software Engineer";
  const query = opts.isGlobal
    ? `${role} remote jobs`
    : `${role} jobs in ${locations[0] ?? "India"}`;

  const data = await fetchStructuredGoogleJobs(query, Math.min(maxItems, 50));

  const rawJobs = (data as any)?.jobs ?? (data as any)?.google_jobs_results ?? (data as any)?.results ?? [];
  if (!Array.isArray(rawJobs)) {
    console.warn(`[ScraperAPI] Google Jobs returned unexpected shape:`, Object.keys(data));
    return [];
  }

  return rawJobs
    .slice(0, maxItems)
    .map((item: Record<string, unknown>): ScrapedJob | null => {
      const title = String(item.title ?? item.job_title ?? item.company_name ?? "").trim();
      const company = String(item.company_name ?? item.company ?? "").trim();
      if (!title || !company) return null;

      const extensions = item.detected_extensions ?? item.extensions ?? {};
      const schedule = (extensions as Record<string, unknown>)?.schedule_type;
      const posted = (extensions as Record<string, unknown>)?.posted_at ?? item.posted_at;

      return {
        jobTitle: title,
        company,
        location: String(item.location ?? ""),
        jobUrl: String(item.link ?? item.apply_link ?? item.url ?? ""),
        jobDescription: item.description ? stripHtml(String(item.description)) : (schedule ? String(schedule) : null),
        salaryRange: item.salary ? String(item.salary) : null,
        postedAt: posted ? String(posted) : null,
        source: "google_jobs",
      };
    })
    .filter((j): j is ScrapedJob => j !== null);
}

export async function scrapeWellfound(
  roles: string[],
  locations: string[],
  maxItems: number,
  opts: ScrapeOpts = {},
): Promise<ScrapedJob[]> {
  const rawRole = roles[0] ?? "Software Engineer";
  const role = opts.exactPhrase ? exactPhrase(rawRole) : rawRole;
  const location = opts.isGlobal ? "Remote" : (locations[0] ?? "India");

  const roleSlug = rawRole.toLowerCase().replace(/\s+/g, "-");
  const locSlug = location.toLowerCase().replace(/\s+/g, "-");
  const searchUrl = `https://wellfound.com/role/l/${roleSlug}/${locSlug}`;

  const html = await fetchPage(searchUrl, { render: true }).catch((err) => {
    console.warn(`[ScraperAPI] Wellfound fetch failed:`, err instanceof Error ? err.message : err);
    return "";
  });
  if (!html) return [];

  console.log(`[ScraperAPI] Wellfound: fetched ${html.length} bytes`);
  const $ = cheerio.load(html);
  const jobs: ScrapedJob[] = [];

  const cards = $("[class*='styles_jobListingCard'], [class*='jobListing'], .job-listing, [data-test='StartupResult']").toArray();

  for (const card of cards.slice(0, maxItems)) {
    try {
      const $c = $(card);
      const title = (
        $c.find("[class*='listingTitle'], h2 a, .content a.title, [data-test='JobTitle']").first().text()
      ).trim();
      const company = (
        $c.find("[class*='companyName'], h3 a, .content a.company, [data-test='StartupName']").first().text()
      ).trim();

      if (!title || !company) continue;

      const loc = $c.find("[class*='location'], .tag-list .tag, [data-test='Location']").first().text().trim() || location;
      const url = $c.find("a[href*='/jobs/']").first().attr("href") || $c.find("a").first().attr("href") || null;
      const salary = $c.find("[class*='compensation'], [class*='salary']").first().text().trim() || null;

      jobs.push({
        jobTitle: title,
        company,
        location: loc,
        jobUrl: url ? (url.startsWith("http") ? url : `https://wellfound.com${url}`) : null,
        jobDescription: null,
        salaryRange: salary,
        postedAt: null,
        source: "wellfound",
      });
    } catch { /* skip */ }
  }

  if (jobs.length === 0 && html.length > 200) {
    console.warn(`[ScraperAPI] 0 Wellfound jobs parsed from ${html.length} bytes. Selectors may need update. HTML preview: ${html.slice(0, 500)}`);
  }

  return jobs;
}

export async function scrapeRemoteOK(
  roles: string[],
  maxItems: number,
  opts: ScrapeOpts = {},
): Promise<ScrapedJob[]> {
  const rawRole = roles[0] ?? "Software Engineer";
  const role = opts.exactPhrase ? exactPhrase(rawRole) : rawRole;

  const html = await fetchPage(
    `https://remoteok.com/api`,
    { countryCode: "us" },
  ).catch((err) => {
    console.warn(`[ScraperAPI] RemoteOK fetch failed:`, err instanceof Error ? err.message : err);
    return "";
  });
  if (!html) return [];

  console.log(`[ScraperAPI] RemoteOK: fetched ${html.length} bytes`);
  let data: Record<string, unknown>[];
  try {
    data = JSON.parse(html) as Record<string, unknown>[];
  } catch {
    // RemoteOK sometimes serves HTML instead of JSON — parse HTML fallback
    const $ = cheerio.load(html);
    const jobs: ScrapedJob[] = [];
    const rows = $("tr.job, tr[data-slug]").toArray();

    for (const row of rows.slice(0, maxItems)) {
      try {
        const $r = $(row);
        const title = $r.find("h2[itemprop='title'], td.company h2").first().text().trim();
        const company = $r.find("h3[itemprop='name'], td.company h3").first().text().trim();
        if (!title || !company) continue;

        const url = $r.find("a[href*='/remote-jobs/']").first().attr("href");
        const tags = $r.find(".tag").toArray().map((t) => $(t).text().trim()).join(", ");
        const salary = $r.find(".salary, [class*='salary']").first().text().trim() || null;

        jobs.push({
          jobTitle: title,
          company,
          location: "Remote",
          jobUrl: url ? `https://remoteok.com${url}` : null,
          jobDescription: tags ? `Tags: ${tags}` : null,
          salaryRange: salary,
          postedAt: $r.find("time, td.time").first().attr("datetime") || null,
          source: "remoteok",
        });
      } catch { /* skip */ }
    }
    return jobs;
  }

  // JSON API response: first item is metadata, rest are jobs
  const roleLower = role.toLowerCase().replace(/"/g, "");
  const roleTokens = roleLower.split(/\s+/);

  return data
    .slice(1) // skip metadata
    .filter((item) => {
      if (!item.position && !item.title) return false;
      const text = `${item.position ?? ""} ${item.company ?? ""} ${Array.isArray(item.tags) ? (item.tags as string[]).join(" ") : ""}`.toLowerCase();
      return roleTokens.some((t) => text.includes(t));
    })
    .slice(0, maxItems)
    .map((item): ScrapedJob => {
      const tags = Array.isArray(item.tags) ? (item.tags as string[]).join(", ") : "";
      return {
        jobTitle: String(item.position ?? item.title ?? "").trim(),
        company: String(item.company ?? "").trim(),
        location: "Remote",
        jobUrl: item.url ? String(item.url) : (item.slug ? `https://remoteok.com/remote-jobs/${item.slug}` : null),
        jobDescription: [item.description ? stripHtml(String(item.description)) : "", tags ? `Tags: ${tags}` : ""].filter(Boolean).join("\n").slice(0, 2000) || null,
        salaryRange: item.salary ? String(item.salary) : null,
        postedAt: item.date ? String(item.date) : null,
        source: "remoteok",
      };
    });
}

export async function scrapeGlassdoor(
  roles: string[],
  locations: string[],
  maxItems: number,
  opts: ScrapeOpts = {},
): Promise<ScrapedJob[]> {
  const rawRole = roles[0] ?? "Software Engineer";
  const role = opts.exactPhrase ? exactPhrase(rawRole) : rawRole;
  const location = opts.isGlobal ? "Remote" : (locations[0] ?? "India");
  const domain = opts.isGlobal ? "www.glassdoor.com" : "www.glassdoor.co.in";

  const searchUrl = `https://${domain}/Job/jobs.htm?sc.keyword=${encodeURIComponent(role)}&locT=N&locName=${encodeURIComponent(location)}`;
  const html = await fetchPage(searchUrl, { render: true, premium: true }).catch((err) => {
    console.warn(`[ScraperAPI] Glassdoor fetch failed:`, err instanceof Error ? err.message : err);
    return "";
  });
  if (!html) return [];

  console.log(`[ScraperAPI] Glassdoor: fetched ${html.length} bytes`);
  if (isGlassdoorAuthWall(html)) {
    console.warn("[ScraperAPI] Glassdoor returned auth wall — skipping");
    return [];
  }

  const $ = cheerio.load(html);
  const jobs: ScrapedJob[] = [];

  const cards = $("[data-test='jobListing'], .react-job-listing, li.jl, [class*='JobCard'], .job-listing").toArray();

  for (const card of cards.slice(0, maxItems)) {
    try {
      const $c = $(card);
      const title = (
        $c.find("[data-test='job-title'], .job-title, .jobTitle, a[data-test='job-link']").first().text()
      ).trim();
      const company = (
        $c.find("[data-test='emp-name'], .employer-name, .jobEmpolyerName, .employerName").first().text()
      ).trim();

      if (!title || !company) continue;

      const loc = (
        $c.find("[data-test='emp-location'], .job-location, .location, .loc").first().text()
      ).trim() || location;

      const url = $c.find("a[data-test='job-link'], a.jobLink, a[href*='/job-listing/']").first().attr("href") || null;
      const salary = $c.find("[data-test='detailSalary'], .salary-estimate, .salaryEstimate").first().text().trim() || null;
      const age = $c.find("[data-test='job-age'], .listing-age, .d-flex .minor").first().text().trim() || null;

      jobs.push({
        jobTitle: title,
        company: company.replace(/\s*\d+(\.\d+)?\s*★?\s*$/, "").trim(),
        location: loc,
        jobUrl: url ? (url.startsWith("http") ? url : `https://${domain}${url}`) : null,
        jobDescription: null,
        salaryRange: salary,
        postedAt: age,
        source: "glassdoor",
      });
    } catch { /* skip */ }
  }

  if (jobs.length === 0 && html.length > 200) {
    console.warn(`[ScraperAPI] 0 Glassdoor jobs parsed from ${html.length} bytes. Selectors may need update. HTML preview: ${html.slice(0, 500)}`);
  }

  return jobs;
}

export async function scrapeInternshala(
  roles: string[],
  locations: string[],
  maxItems: number,
  opts: ScrapeOpts = {},
): Promise<ScrapedJob[]> {
  if (opts.isGlobal) return [];

  const rawRole = roles[0] ?? "Software Engineer";
  const role = opts.exactPhrase ? exactPhrase(rawRole) : rawRole;
  const location = locations[0] ?? "India";
  const slug = rawRole.toLowerCase().replace(/\s+/g, "-");
  const locSlug = location.toLowerCase().replace(/\s+/g, "-");

  const searchUrl = `https://internshala.com/jobs/${slug}-jobs-in-${locSlug}/`;
  const html = await fetchPage(searchUrl, { render: true, countryCode: "in" }).catch((err) => {
    console.warn(`[ScraperAPI] Internshala fetch failed:`, err instanceof Error ? err.message : err);
    return "";
  });
  if (!html) return [];

  console.log(`[ScraperAPI] Internshala: fetched ${html.length} bytes`);
  const $ = cheerio.load(html);
  const jobs: ScrapedJob[] = [];

  const cards = $(".individual_internship, .internship_meta, [class*='individual_internship'], .container-fluid .internship").toArray();

  for (const card of cards.slice(0, maxItems)) {
    try {
      const $c = $(card);
      const title = (
        $c.find(".job-internship-name, h3.job-internship-name a, .heading_4_5 a, .profile a").first().text()
      ).trim();
      const company = (
        $c.find(".company_name, .heading_6 a, .company_and_premium a, p.company-name").first().text()
      ).trim();

      if (!title || !company) continue;

      const loc = $c.find(".location_link, .individual_internship_details .location_link a, #location_names a, .row-1-item .location_link").first().text().trim() || location;
      const url = $c.find("a[href*='/jobs/'], a.view_detail_button, .heading_4_5 a").first().attr("href") || null;
      const salary = $c.find(".salary, .desktop-text .salary, .stipend, .CTC").first().text().trim() || null;
      const skills = $c.find(".round_tabs, .skill_tag").toArray().map((t) => $(t).text().trim()).filter(Boolean).join(", ");
      const desc = $c.find(".heading_5_5, .internship_other_details").first().text().trim();

      jobs.push({
        jobTitle: title,
        company,
        location: loc,
        jobUrl: url ? (url.startsWith("http") ? url : `https://internshala.com${url}`) : null,
        jobDescription: [desc, skills ? `Skills: ${skills}` : ""].filter(Boolean).join("\n").slice(0, 2000) || null,
        salaryRange: salary,
        postedAt: $c.find(".status-container .status, .posted_by_container, .days_since").first().text().trim() || null,
        source: "internshala",
      });
    } catch { /* skip */ }
  }

  if (jobs.length === 0 && html.length > 200) {
    console.warn(`[ScraperAPI] 0 Internshala jobs parsed from ${html.length} bytes. Selectors may need update. HTML preview: ${html.slice(0, 500)}`);
  }

  return jobs;
}
