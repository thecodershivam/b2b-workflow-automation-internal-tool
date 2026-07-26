import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { type AppEnv } from "../lib/middleware";
import {
  scrapeNaukri,
  scrapeIndeed,

  scrapeLinkedin,
  scrapeGlassdoor,
  scrapeWellfound,
  scrapeRemoteOK,
  scrapeInternshala,
  isScraperApiConfigured,
  isGlobalRemoteClient,
  type ScrapedJob,
  type ScrapeOpts,
} from "../lib/apifyJobs";
import { scrapeJSearch, isJSearchConfigured } from "../lib/jsearch";
import { serperSearch, isSerperConfigured, findDecisionMakers } from "../lib/serper";
import { scoreJobs, gateJobs, type ScanOverrides } from "../lib/jobScorer";
import { prisma } from "../prisma";
import { RawJobSearchSchema, RawJobSaveSchema } from "../types";
import type { Client } from "@prisma/client";

const SERPER_SITE: Record<string, string> = {
  naukri: "naukri.com",
  indeed: "indeed.com",
  linkedin: "linkedin.com/jobs",
  glassdoor: "glassdoor.co.in",
  wellfound: "wellfound.com",
  remoteok: "remoteok.com",
  internshala: "internshala.com",

};

const TITLE_NOISE = /^\d+\s+to\s+\d+\s+year|^\d+[-–]\d+\s+year|^bengaluru|^mumbai|^delhi|^noida|^pune|^hyderabad|^chennai|^remote|^india|^naukri|^indeed|^glassdoor|^wellfound|^internshala|^linkedin|\bjobs?\b/i;

function parseSerperJobResult(
  r: { title: string; link: string; snippet: string },
  platform: string,
  keyword: string,
  location: string | undefined,
): ScrapedJob | null {
  const clean = r.title
    .replace(/\s*[-|·]\s*(naukri\.com|indeed\.com|linkedin\.com|glassdoor\.[a-z.]+|wellfound\.com|remoteok\.com|internshala\.com).*/i, "")
    .replace(/\s*\|\s*LinkedIn.*$/i, "")
    .replace(/\s*-\s*Naukri\.com\s*$/i, "")
    .trim();

  let jobTitle = keyword;
  let company = "";

  const atMatch = clean.match(/^(.+?)\s+(?:at|@)\s+(.+)$/i);
  if (atMatch) {
    jobTitle = (atMatch[1] ?? keyword).trim();
    company = (atMatch[2] ?? "").trim();
  } else {
    const parts = clean.split(/\s*-\s*/).map(s => s.trim()).filter(Boolean);
    if (parts.length >= 2) {
      jobTitle = parts[0] ?? keyword;
      for (let i = 1; i < parts.length; i++) {
        const p = parts[i] ?? "";
        if (!TITLE_NOISE.test(p) && p.length > 1 && p.length < 60) {
          company = p;
          break;
        }
      }
    }
  }

  if (!company || !jobTitle) return null;
  if (/^\d+$/.test(company) || company.length < 2) return null;

  return {
    jobTitle,
    company,
    location: location ?? null,
    jobUrl: r.link,
    jobDescription: r.snippet ?? null,
    salaryRange: null,
    postedAt: null,
    source: platform,
  };
}

function buildSerperQuery(platform: string, keyword: string, location: string | undefined): string {
  const site = SERPER_SITE[platform] ?? "";
  const loc = location ?? "";

  if (platform === "naukri") {
    return `site:naukri.com inurl:job-listings "${keyword}" ${loc}`.trim();
  }
  if (platform === "linkedin") {
    return `site:linkedin.com/jobs "${keyword}" ${loc}`.trim();
  }
  const siteFilter = site ? `site:${site}` : "";
  return `"${keyword}" ${loc ? `"${loc}"` : ""} ${siteFilter}`.trim();
}

async function serperJobFallback(
  platform: string,
  keyword: string,
  location: string | undefined,
  maxItems: number,
): Promise<ScrapedJob[]> {
  if (!isSerperConfigured()) return [];

  const query = buildSerperQuery(platform, keyword, location);
  console.log(`[Studio] Serper fallback for ${platform}: "${query}"`);

  let results: { title: string; link: string; snippet: string }[] = [];
  try {
    results = await serperSearch(query, Math.min(maxItems, 10));
    if (results.length < 3) {
      const q2 = buildSerperQuery(platform, keyword, undefined);
      if (q2 !== query) {
        const r2 = await serperSearch(q2, Math.min(maxItems, 10));
        results = [...results, ...r2];
      }
    }
  } catch (err) {
    console.warn(`[Studio] Serper fallback failed:`, err instanceof Error ? err.message : err);
    return [];
  }

  const site = SERPER_SITE[platform] ?? "";
  const seen = new Set<string>();
  return results
    .filter(r => !site || r.link.toLowerCase().includes(site.split("/")[0] ?? site))
    .map(r => parseSerperJobResult(r, platform, keyword, location))
    .filter((j): j is ScrapedJob => j !== null && !!j.company)
    .filter(j => {
      const key = `${j.jobTitle}|${j.company}`.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, maxItems);
}

// ---- Post-scrape relevance filtering ----

const INDIA_CITIES = [
  "bangalore", "bengaluru", "mumbai", "delhi", "noida", "pune", "hyderabad",
  "chennai", "kolkata", "gurgaon", "gurugram", "ahmedabad", "jaipur", "lucknow",
  "kochi", "chandigarh", "indore", "coimbatore", "nagpur", "bhubaneswar",
  "thiruvananthapuram", "visakhapatnam", "goa", "surat", "patna", "mangalore",
];

function isRelevantTitle(jobTitle: string, keyword: string): boolean {
  const title = jobTitle.toLowerCase();
  const search = keyword.toLowerCase();
  if (title.includes(search)) return true;
  const searchWords = search.split(/\s+/).filter((w) => w.length >= 2);
  if (searchWords.length === 0) return true;
  const matchCount = searchWords.filter((w) => title.includes(w)).length;
  if (searchWords.length <= 2) return matchCount === searchWords.length;
  return matchCount >= Math.ceil(searchWords.length / 2);
}

function isRelevantLocation(
  jobLocation: string | null,
  searchLocation: string | undefined,
): boolean {
  if (!searchLocation || !jobLocation) return true;
  const loc = jobLocation.toLowerCase();
  const search = searchLocation.toLowerCase();
  if (loc.includes(search) || search.includes(loc)) return true;
  if (loc.includes("remote")) return true;
  if (search.includes("india")) {
    if (loc.includes("india")) return true;
    return INDIA_CITIES.some((city) => loc.includes(city));
  }
  const searchParts = search.split(/[,\s]+/).filter((w) => w.length > 2);
  return searchParts.some((p) => loc.includes(p));
}

function filterAndDedupe(
  jobs: ScrapedJob[],
  keyword: string,
  location: string | undefined,
  excludeCompanies?: string[],
  excludeTitleKeywords?: string[],
): { filtered: ScrapedJob[]; rawCount: number } {
  const rawCount = jobs.length;
  const blocked = (excludeCompanies ?? []).map(c => c.toLowerCase().trim());
  const blockedKw = (excludeTitleKeywords ?? []).map(k => k.toLowerCase().trim());
  const seen = new Set<string>();

  const filtered = jobs.filter((job) => {
    const dedupeKey = `${job.jobTitle}|${job.company}`.toLowerCase();
    if (seen.has(dedupeKey)) return false;
    seen.add(dedupeKey);

    if (!isRelevantTitle(job.jobTitle, keyword)) return false;
    if (!isRelevantLocation(job.location, location)) return false;

    const compLower = job.company.toLowerCase().trim();
    if (blocked.some(b => b && compLower.includes(b))) return false;

    const titleLower = job.jobTitle.toLowerCase();
    if (blockedKw.some(kw => kw && titleLower.includes(kw))) return false;

    return true;
  });
  return { filtered, rawCount };
}

// ---- Scrape a single platform ----

async function scrapePlatform(
  platform: string,
  roles: string[],
  locations: string[],
  maxItems: number,
  opts: ScrapeOpts,
): Promise<ScrapedJob[]> {
  switch (platform) {
    case "naukri":
      return scrapeNaukri(roles, locations, maxItems, opts.minYears ?? undefined, opts);
    case "indeed":
      return scrapeIndeed(roles, locations, maxItems, opts);
    case "linkedin":
      return scrapeLinkedin(roles, locations, maxItems, opts.minYears ?? undefined, opts);
    case "glassdoor":
      return scrapeGlassdoor(roles, locations, maxItems, opts);
    case "wellfound":
      return scrapeWellfound(roles, locations, maxItems, opts);
    case "remoteok":
      return scrapeRemoteOK(roles, maxItems, opts);
    case "internshala":
      return scrapeInternshala(roles, locations, maxItems, opts);
    case "jsearch":
      return scrapeJSearch(roles, locations, maxItems, opts);
    default:
      return [];
  }
}

function parseArr(s: string | null | undefined): string[] {
  if (!s) return [];
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

// ---- Router ----

const jobSearchStudioRouter = new Hono<AppEnv>();

// POST /search — scrape one or many platforms, optionally score results
jobSearchStudioRouter.post(
  "/search",
  zValidator("json", RawJobSearchSchema),
  async (c) => {
    const body = c.req.valid("json");
    const {
      keyword, location, maxItems, exactPhrase,
      minYears, maxYears, workMode,
      excludeCompanies, excludeTitleKeywords,
      scoreResults, clientId,
    } = body;

    // Resolve platforms: prefer `platforms` array, fall back to single `platform`
    const platforms: string[] = body.platforms && body.platforms.length > 0
      ? body.platforms
      : body.platform
        ? [body.platform]
        : ["linkedin"];

    const needsApify = platforms.some((p: string) => !["jsearch", "remoteok"].includes(p));
    if (needsApify && !isScraperApiConfigured()) {
      return c.json(
        { error: { message: "Apify not configured", code: "APIFY_NOT_CONFIGURED" } },
        400,
      );
    }
    if (!needsApify && !isJSearchConfigured()) {
      return c.json(
        { error: { message: "RapidAPI not configured", code: "RAPIDAPI_NOT_CONFIGURED" } },
        400,
      );
    }

    const roles = [keyword];
    const locations = location ? [location] : ["India"];
    const isGlobal = workMode === "remote" && isGlobalRemoteClient(locations, workMode);
    const opts: ScrapeOpts = {
      exactPhrase: exactPhrase ?? false,
      minYears,
      maxYears,
      isGlobal,
    };

    console.log(
      `[Studio] Search: platforms=${platforms.join(",")}, keyword="${keyword}", ` +
      `location="${location ?? "default"}", global=${isGlobal}, score=${scoreResults}`,
    );

    // Scrape all platforms in parallel
    const platformResults = await Promise.all(
      platforms.map(async (p) => {
        try {
          let jobs = await scrapePlatform(p, roles, locations, maxItems, opts);

          // Serper fallback if platform returned nothing
          if (jobs.length === 0) {
            console.log(`[Studio] ${p}: 0 results, trying Serper fallback`);
            jobs = await serperJobFallback(p, keyword, location, maxItems);
          }

          return jobs;
        } catch (err) {
          console.error(`[Studio] ${p} failed:`, (err as Error).message);
          return [] as ScrapedJob[];
        }
      }),
    );

    let allJobs = platformResults.flat();

    // Filter + deduplicate + apply exclusions
    const { filtered } = filterAndDedupe(
      allJobs, keyword, location, excludeCompanies, excludeTitleKeywords,
    );
    allJobs = filtered;

    console.log(`[Studio] After filter/dedup: ${allJobs.length} jobs`);

    // Optional: score results against client profile
    let scoredJobs: Array<ScrapedJob & { matchScore?: number; matchReason?: string | null }> = allJobs;

    if (scoreResults && clientId) {
      const client = await prisma.client.findUnique({ where: { id: clientId } });
      if (client) {
        const overrides: ScanOverrides = {
          titles: [keyword],
          excludeCompanies,
          excludeTitleKeywords,
          minYears: minYears ?? undefined,
          maxYears: maxYears ?? undefined,
        };
        const scored = scoreJobs(allJobs, client, overrides);
        scoredJobs = scored
          .sort((a, b) => b.matchScore - a.matchScore)
          .map((j) => ({
            ...j,
            matchScore: j.matchScore,
            matchReason: j.matchReason,
          }));
      }
    }

    // Build per-platform counts for UI
    const platformCounts: Record<string, number> = {};
    for (const j of scoredJobs) {
      platformCounts[j.source] = (platformCounts[j.source] ?? 0) + 1;
    }

    console.log(`[Studio] Returning ${scoredJobs.length} jobs (platforms: ${JSON.stringify(platformCounts)})`);
    return c.json({
      data: {
        jobs: scoredJobs,
        total: scoredJobs.length,
        platforms: platforms,
        platformCounts,
      },
    });
  },
);

// POST /save — persist CSM-selected jobs, optionally enrich DMs
jobSearchStudioRouter.post(
  "/save",
  zValidator("json", RawJobSaveSchema),
  async (c) => {
    const { clientId, jobs, enrichDMs } = c.req.valid("json");

    let saved = 0;
    let skipped = 0;
    const savedIds: string[] = [];

    for (const job of jobs) {
      const existing = await prisma.jobMatch.findFirst({
        where: { clientId, company: job.company, jobTitle: job.jobTitle },
      });

      if (existing) {
        skipped++;
        continue;
      }

      const created = await prisma.jobMatch.create({
        data: {
          clientId,
          jobTitle: job.jobTitle,
          company: job.company,
          location: job.location ?? null,
          jobUrl: job.jobUrl ?? null,
          jobDescription: job.jobDescription ?? null,
          salaryRange: job.salaryRange ?? null,
          source: job.source,
          status: "new",
        },
      });

      savedIds.push(created.id);
      saved++;
    }

    // Fire DM enrichment in background (non-blocking)
    if (enrichDMs && savedIds.length > 0 && isSerperConfigured()) {
      enrichDecisionMakers(savedIds).catch((err) =>
        console.error("[Studio] DM enrichment failed:", err),
      );
    }

    return c.json({ data: { saved, skipped, total: jobs.length } });
  },
);

async function enrichDecisionMakers(jobMatchIds: string[]): Promise<void> {
  const jobs = await prisma.jobMatch.findMany({
    where: { id: { in: jobMatchIds } },
  });

  let enriched = 0;
  for (const job of jobs) {
    try {
      const dms = await findDecisionMakers(job.company, job.jobTitle, job.location);
      if (dms.length > 0) {
        await prisma.jobMatch.update({
          where: { id: job.id },
          data: { decisionMakers: JSON.stringify(dms) },
        });
        enriched++;
      }
    } catch (e) {
      console.error(`[Studio] DM enrichment failed for ${job.company}:`, e);
    }
  }
  console.log(`[Studio] DM enrichment done: ${enriched}/${jobs.length} enriched`);
}

// GET /prefill?clientId= — return client profile data for pre-filling studio fields
jobSearchStudioRouter.get("/prefill", async (c) => {
  const clientId = c.req.query("clientId");
  if (!clientId) {
    return c.json({ error: { message: "clientId required", code: "BAD_REQUEST" } }, 400);
  }

  const client = await prisma.client.findUnique({ where: { id: clientId } });
  if (!client) {
    return c.json({ error: { message: "Client not found", code: "NOT_FOUND" } }, 404);
  }

  const years = client.yearsExperience ?? null;
  return c.json({
    data: {
      keyword: parseArr(client.targetRoles)[0] ?? "",
      location: parseArr(client.targetLocations)[0] ?? "",
      workMode: client.workMode ?? "any",
      minYears: years !== null ? Math.max(0, years - 2) : undefined,
      maxYears: years !== null ? years + 3 : undefined,
      excludeCompanies: parseArr(client.blockedCompanies),
      targetRoles: parseArr(client.targetRoles),
      targetLocations: parseArr(client.targetLocations),
      skills: parseArr(client.skills),
    },
  });
});

export { jobSearchStudioRouter };
