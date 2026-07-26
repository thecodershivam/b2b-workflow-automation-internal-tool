import { env } from "../env";
import type { ScrapedJob } from "./apifyJobs";

export interface DecisionMakerResult {
  name: string;
  title: string;
  linkedin: string;
  email?: string;
  confidence: number;
  category: "hr_talent" | "leadership" | "job_recruiter";
}

interface SerperResult {
  title: string;
  link: string;
  snippet: string;
}

export function isSerperConfigured(): boolean {
  return !!env.SERPER_API_KEY;
}

// Serper allows 5 req/sec. We pace at 4/sec (250ms gap) to leave headroom.
const SERPER_MIN_GAP_MS = 250;
let serperNextSlot = 0;

async function serperRateLimit(): Promise<void> {
  const now = Date.now();
  const wait = Math.max(0, serperNextSlot - now);
  serperNextSlot = Math.max(now, serperNextSlot) + SERPER_MIN_GAP_MS;
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}

export interface SerperNewsResult {
  title: string;
  link: string;
  snippet: string;
  source?: string;
  date?: string; // human-readable, e.g. "3 days ago"
  imageUrl?: string;
}

export async function serperNewsSearch(
  query: string,
  num = 10,
  attempt = 0,
): Promise<SerperNewsResult[]> {
  if (!isSerperConfigured()) return [];
  await serperRateLimit();
  const res = await fetch("https://google.serper.dev/news", {
    method: "POST",
    headers: {
      "X-API-KEY": env.SERPER_API_KEY ?? "",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ q: query, num, gl: "in", hl: "en" }),
  });

  if (res.status === 429 && attempt < 3) {
    const backoff = 1000 * (attempt + 1);
    console.warn(`[Serper:news] 429 rate-limited, retrying in ${backoff}ms (attempt ${attempt + 1}/3)`);
    await new Promise((r) => setTimeout(r, backoff));
    return serperNewsSearch(query, num, attempt + 1);
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error(`[Serper:news] HTTP ${res.status} for "${query.slice(0, 80)}": ${body.slice(0, 200)}`);
    return [];
  }

  const data = (await res.json()) as { news?: SerperNewsResult[] };
  return data.news ?? [];
}

export async function serperSearch(query: string, num = 8, attempt = 0): Promise<SerperResult[]> {
  await serperRateLimit();
  const res = await fetch("https://google.serper.dev/search", {
    method: "POST",
    headers: {
      "X-API-KEY": env.SERPER_API_KEY ?? "",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ q: query, num, gl: "in", hl: "en" }),
  });

  if (res.status === 429 && attempt < 3) {
    const backoff = 1000 * (attempt + 1);
    console.warn(`[Serper] 429 rate-limited, retrying in ${backoff}ms (attempt ${attempt + 1}/3) for query "${query.slice(0, 60)}"`);
    await new Promise((r) => setTimeout(r, backoff));
    return serperSearch(query, num, attempt + 1);
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error(`[Serper] HTTP ${res.status} for query "${query.slice(0, 80)}": ${body.slice(0, 200)}`);
    throw new Error(`Serper: HTTP ${res.status}`);
  }
  const data = (await res.json()) as { organic?: SerperResult[] };
  return data.organic ?? [];
}

// Domains we never accept as a company's real site (aggregators, social, listings).
const BLOCKED_DOMAIN_SUBSTRINGS = [
  "linkedin.com",
  "facebook.com",
  "instagram.com",
  "twitter.com",
  "x.com",
  "youtube.com",
  "wikipedia.org",
  "wikidata.org",
  "crunchbase.com",
  "glassdoor.com",
  "ambitionbox.com",
  "indeed.com",
  "naukri.com",
  "monster.com",
  "ziprecruiter.com",
  "google.com",
  "bing.com",
  "yahoo.com",
  "tracxn.com",
  "pitchbook.com",
  "zoominfo.com",
  "rocketreach.co",
  "apollo.io",
  "lusha.com",
  "signalhire.com",
  "bloomberg.com",
  "reuters.com",
  "yourstory.com",
  "inc42.com",
  "techcrunch.com",
  "businesswire.com",
  "prnewswire.com",
  "github.com",
  "medium.com",
  "f6s.com",
  "amazon.com",
  "amazon.in",
  "flipkart.com",
];

function extractHostname(url: string): string | null {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return null;
  }
}

function isBlockedDomain(host: string): boolean {
  return BLOCKED_DOMAIN_SUBSTRINGS.some((b) => host === b || host.endsWith(`.${b}`) || host.includes(b));
}

/**
 * Resolve a company's real website domain via Google (Serper).
 * Returns the bare hostname (e.g. "e2m-solutions.com") or null if no plausible match.
 * Strips www., skips known aggregators/social/listing sites.
 */
export async function resolveCompanyDomain(company: string): Promise<string | null> {
  if (!isSerperConfigured()) return null;
  const clean = company.trim();
  if (!clean) return null;

  const queries = [
    `"${clean}" official website`,
    `${clean} careers site`,
    `${clean}`,
  ];

  for (const q of queries) {
    let results: SerperResult[] = [];
    try {
      results = await serperSearch(q, 10);
    } catch (err) {
      console.warn(`[resolveCompanyDomain] Serper failed for "${q}":`, err instanceof Error ? err.message : err);
      continue;
    }
    for (const r of results) {
      const host = extractHostname(r.link);
      if (!host) continue;
      if (isBlockedDomain(host)) continue;
      // Skip obvious junk: tld-only, single-letter, etc.
      if (host.length < 4 || !host.includes(".")) continue;
      console.log(`[resolveCompanyDomain] company="${clean}" -> ${host} (via "${q.slice(0, 60)}")`);
      return host;
    }
  }

  console.log(`[resolveCompanyDomain] company="${clean}" -> no domain found`);
  return null;
}

export async function searchNaukriJobs(role: string, location: string): Promise<ScrapedJob[]> {
  const results = await serperSearch(`site:naukri.com "${role}" "${location}"`, 10);

  return results
    .filter((r) => r.link.includes("naukri.com"))
    .slice(0, 10)
    .map((r): ScrapedJob | null => {
      // Title format: "Role at Company - Naukri.com" or "Company - Role | Naukri"
      const clean = r.title.replace(/[-|]?\s*naukri\.com.*/i, "").trim();
      const atIdx = clean.toLowerCase().lastIndexOf(" at ");
      const jobTitle = atIdx > 0 ? clean.slice(0, atIdx).trim() : role;
      const company = atIdx > 0 ? clean.slice(atIdx + 4).trim() : clean;
      if (!company) return null;
      return {
        jobTitle,
        company,
        location: location ?? null,
        jobUrl: r.link,
        jobDescription: r.snippet ?? null,
        salaryRange: null,
        postedAt: null,
        source: "naukri",
      };
    })
    .filter((j): j is ScrapedJob => j !== null);
}

function parseLinkedinResult(
  result: SerperResult,
  category: DecisionMakerResult["category"],
  company: string
): DecisionMakerResult | null {
  if (!result.link.includes("linkedin.com/in/")) return null;

  const linkedin = result.link
    .replace(/\?.*$/, "")
    .replace(/\/+$/, "");

  // LinkedIn titles: "Name - Title - Company | LinkedIn" or "Name – Title at Company"
  const cleaned = result.title
    .replace(/\s*[-–|]\s*LinkedIn$/i, "")
    .replace(/\s*\|\s*LinkedIn$/i, "")
    .trim();

  // Split on " - " or " – " to get [name, title+company]
  const parts = cleaned.split(/\s+[-–]\s+/);
  const name = parts[0]?.trim() ?? "";
  const titlePart = parts.slice(1).join(" - ").trim();

  if (!name || name.length < 2) return null;

  // Use snippet for additional title context if title part is empty
  const title = titlePart || result.snippet?.split(/[.·]/)?.find((s) => s.trim().length > 0)?.trim() || "";

  // Check relevance: company name should appear in title or snippet
  const lowerCompany = company.toLowerCase();
  const combinedText = `${result.title} ${result.snippet}`.toLowerCase();
  const companyWords = lowerCompany.split(/\s+/).filter((w) => w.length > 2);
  const isRelevant = companyWords.some((w) => combinedText.includes(w));
  if (!isRelevant) return null;

  return {
    name,
    title,
    linkedin,
    confidence: 70,
    category,
  };
}

const INDIA_KEYWORDS = [
  "india", "bangalore", "bengaluru", "mumbai", "delhi", "ncr",
  "hyderabad", "chennai", "pune", "kolkata", "gurgaon", "gurugram",
  "noida", "ahmedabad", "jaipur", "kochi", "thiruvananthapuram",
  "coimbatore", "indore", "chandigarh",
];

function isIndiaLocation(location?: string | null): boolean {
  if (!location) return false;
  const lower = location.toLowerCase();
  return INDIA_KEYWORDS.some((kw) => lower.includes(kw));
}

export async function findDecisionMakers(
  company: string,
  jobTitle: string,
  location?: string | null
): Promise<DecisionMakerResult[]> {
  const locationSuffix = isIndiaLocation(location)
    ? ` "India" OR "Bangalore" OR "Mumbai" OR "Delhi" OR "Hyderabad" OR "Chennai" OR "Pune"`
    : "";

  const [hr1, hr2, hr3, lead1, lead2, recruiter1] = await Promise.all([
    serperSearch(`"${company}" "head of talent" OR "talent acquisition" OR "HR director"${locationSuffix} site:linkedin.com/in`, 8),
    serperSearch(`"${company}" "recruiter" OR "hiring" OR "people operations"${locationSuffix} site:linkedin.com/in`, 8),
    serperSearch(`"${company}" "human resources" OR "talent partner"${locationSuffix} site:linkedin.com/in`, 8),
    serperSearch(`"${company}" "founder" OR "co-founder" OR "CEO" OR "CTO" OR "director"${locationSuffix} site:linkedin.com/in`, 8),
    serperSearch(`"${company}" "VP" OR "head of engineering" OR "head of product"${locationSuffix} site:linkedin.com/in`, 8),
    serperSearch(`"${company}" "${jobTitle}" "posted by" OR "recruiter" OR "hiring for"${locationSuffix} site:linkedin.com/in`, 8),
  ]);

  const candidates: DecisionMakerResult[] = [];

  for (const r of [...hr1, ...hr2, ...hr3]) {
    const dm = parseLinkedinResult(r, "hr_talent", company);
    if (dm) candidates.push(dm);
  }
  for (const r of [...lead1, ...lead2]) {
    const dm = parseLinkedinResult(r, "leadership", company);
    if (dm) candidates.push(dm);
  }
  for (const r of recruiter1) {
    const dm = parseLinkedinResult(r, "job_recruiter", company);
    if (dm) candidates.push(dm);
  }

  // Deduplicate by LinkedIn URL; priority: job_recruiter > hr_talent > leadership
  const categoryPriority: Record<string, number> = {
    job_recruiter: 0,
    hr_talent: 1,
    leadership: 2,
  };

  const deduped = new Map<string, DecisionMakerResult>();
  for (const dm of candidates) {
    const key = dm.linkedin.toLowerCase();
    const existing = deduped.get(key);
    if (!existing) {
      deduped.set(key, dm);
    } else {
      const existingPrio = categoryPriority[existing.category] ?? 99;
      const newPrio = categoryPriority[dm.category] ?? 99;
      if (newPrio < existingPrio) {
        deduped.set(key, dm);
      }
    }
  }

  return Array.from(deduped.values()).slice(0, 12);
}
