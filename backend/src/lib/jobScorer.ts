import type { Client } from "@prisma/client";
import type { ScrapedJob } from "./apifyJobs";
import { compileTitleGate, titlePassesGate, type TitleGateConfig } from "./titleVariants";

// Per-scan overrides. Anything left undefined falls back to the client profile.
export interface ScanOverrides {
  titles?: string[];
  titleAliases?: string[];
  matchMode?: "exact_smart" | "loose";
  excludeTitleKeywords?: string[];
  locations?: string[];
  excludeCompanies?: string[];
  minYears?: number | null;
  maxYears?: number | null;
  minSalaryLpa?: number | null;
}

// Apply the title gate + company-block veto BEFORE scoring. Returns the kept
// jobs plus a count of what was dropped (for telemetry / logs). The gate is
// only active when the override or client profile has at least one title to
// match; otherwise every job is kept (existing behaviour).
export function gateJobs(
  jobs: ScrapedJob[],
  client: Client,
  overrides: ScanOverrides = {},
): { kept: ScrapedJob[]; droppedByTitle: number; droppedByCompany: number } {
  const titles =
    overrides.titles && overrides.titles.length > 0
      ? overrides.titles
      : parseArr(client.targetRoles);
  const aliases = overrides.titleAliases ?? [];
  const excludeKeywords = overrides.excludeTitleKeywords ?? [];
  const excludeCompanies = (
    overrides.excludeCompanies && overrides.excludeCompanies.length > 0
      ? overrides.excludeCompanies
      : parseArr(client.blockedCompanies)
  ).map((c) => c.toLowerCase().trim());

  const mode = overrides.matchMode ?? "exact_smart";

  const gateActive = titles.length > 0 || excludeKeywords.length > 0;
  const gate: TitleGateConfig = {
    titles,
    aliases,
    mode,
    excludeKeywords,
  };
  const compiled = compileTitleGate(gate);

  let droppedByTitle = 0;
  let droppedByCompany = 0;
  const kept: ScrapedJob[] = [];

  for (const j of jobs) {
    const companyLower = j.company.toLowerCase().trim();
    if (excludeCompanies.some((c) => c && companyLower.includes(c))) {
      droppedByCompany++;
      continue;
    }
    if (gateActive && !titlePassesGate(j.jobTitle, compiled, mode)) {
      droppedByTitle++;
      continue;
    }
    kept.push(j);
  }
  return { kept, droppedByTitle, droppedByCompany };
}

export interface ScoredJob extends ScrapedJob {
  matchScore: number;
  matchReason: string | null;
  keywordScore: number;
  aiScore: number | null;
  // Whether the job's location is acceptable for the client's targets. Used by
  // the opt-in strict-location filter; scoring still runs regardless.
  locationMatched: boolean;
}

interface ScoringContext {
  targetRoles: string[];
  targetRoleTokens: Set<string>[];
  targetLocations: string[];
  targetLocationsLower: string[];
  targetCompanies: Set<string>;
  blockedCompanies: Set<string>;
  skills: Set<string>;
  workMode: string;
  yearsExperience: number | null;
  minSalaryLpa: number | null;
  maxSalaryLpa: number | null;
  clientLocation: string | null;
}

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "of", "to", "in", "at", "for", "on", "with", "by",
  "from", "as", "is", "be", "are", "was", "were", "this", "that", "we", "you",
  "your", "our", "their", "i", "me", "my", "us", "it", "its", "will", "would", "can",
  "could", "should", "have", "has", "had", "but", "not", "no", "all", "any", "some",
]);

const INDIA_HINTS = [
  "india", "bengaluru", "bangalore", "mumbai", "delhi", "ncr", "gurgaon", "gurugram",
  "noida", "hyderabad", "chennai", "pune", "kolkata", "ahmedabad", "jaipur", "kochi",
  "trivandrum", "indore", "lucknow", "chandigarh", "surat", "vadodara", "nagpur",
  "coimbatore", "thiruvananthapuram",
];

function tokenize(s: string | null | undefined): Set<string> {
  if (!s) return new Set();
  const tokens = s
    .toLowerCase()
    .replace(/[^a-z0-9+#./\s-]/g, " ")
    .split(/[\s/.-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
  return new Set(tokens);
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

export function extractSkillsFromCv(client: Client): string[] {
  // Prefer the explicit skills field if present
  const explicit = parseArr(client.skills);
  if (explicit.length > 0) return explicit;
  if (!client.parsedCv) return [];
  try {
    const parsed = JSON.parse(client.parsedCv);
    return Array.isArray(parsed.skills) ? parsed.skills : [];
  } catch {
    return [];
  }
}

export function getSeniorityLabel(years: number | null): string {
  if (years === null || years === undefined) return "any level";
  if (years <= 2) return "Junior/Entry-level (0-2 yrs)";
  if (years <= 5) return "Mid-level (3-5 yrs)";
  if (years <= 8) return "Senior (6-8 yrs)";
  if (years <= 12) return "Lead/Staff (9-12 yrs)";
  return "Director/Principal (13+ yrs)";
}

// 0 = junior, 1 = mid, 2 = senior, 3 = lead/staff, 4 = director+
function bandFromYears(years: number | null): number | null {
  if (years === null || years === undefined) return null;
  if (years <= 2) return 0;
  if (years <= 5) return 1;
  if (years <= 8) return 2;
  if (years <= 12) return 3;
  return 4;
}

function bandFromTitle(title: string): number | null {
  const t = title.toLowerCase();
  if (/\b(intern|trainee|fresher|graduate)\b/.test(t)) return 0;
  if (/\b(junior|jr\.?|entry|associate)\b/.test(t)) return 0;
  if (/\b(senior|sr\.?)\b/.test(t)) return 2;
  if (/\b(lead|staff|principal|architect)\b/.test(t)) return 3;
  if (/\b(director|head|vp|vice president|chief|cxo|cto|cpo|ceo|cmo)\b/.test(t)) return 4;
  if (/\b(manager|mgr)\b/.test(t)) return 2; // manager skews senior
  return null;
}

function detectWorkMode(job: ScrapedJob): "remote" | "hybrid" | "onsite" | null {
  const text = `${job.jobTitle} ${job.location ?? ""} ${job.jobDescription ?? ""}`.toLowerCase();
  if (/\b(fully remote|100% remote|work from home|wfh|remote-only)\b/.test(text)) return "remote";
  if (/\bhybrid\b/.test(text)) return "hybrid";
  if (/\bremote\b/.test(text)) return "remote";
  if (/\b(onsite|on-site|in-office|in office)\b/.test(text)) return "onsite";
  return null;
}

function parseSalaryFloor(salaryRange: string | null | undefined): number | null {
  if (!salaryRange) return null;
  // Match the highest number in a range like "12-18 LPA" or "₹15,00,000"
  const cleaned = salaryRange.replace(/,/g, "");
  const nums = cleaned.match(/\d+(?:\.\d+)?/g);
  if (!nums || nums.length === 0) return null;
  // If absolute INR (>= 50000), convert to LPA
  const values = nums.map(Number);
  // Use min of the range as the salary floor for the job
  let floor = Math.min(...values);
  if (floor >= 50000) floor = floor / 100000;
  return floor;
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const t of a) if (b.has(t)) intersection++;
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function buildContext(client: Client, overrides: ScanOverrides = {}): ScoringContext {
  const targetRolesRaw =
    overrides.titles && overrides.titles.length > 0
      ? [...overrides.titles, ...(overrides.titleAliases ?? [])]
      : parseArr(client.targetRoles);
  const targetLocations =
    overrides.locations && overrides.locations.length > 0
      ? overrides.locations
      : parseArr(client.targetLocations);
  const targetCompanies = parseArr(client.targetCompanies);
  const blockedCompaniesRaw =
    overrides.excludeCompanies && overrides.excludeCompanies.length > 0
      ? overrides.excludeCompanies
      : parseArr(client.blockedCompanies);
  const skills = extractSkillsFromCv(client);
  const minSalary =
    overrides.minSalaryLpa != null ? overrides.minSalaryLpa : client.minSalaryLpa ?? null;
  // Use the midpoint of the override range (if provided) when deciding
  // seniority alignment, otherwise stick with the client's profile years.
  const effectiveYears =
    overrides.minYears != null && overrides.maxYears != null
      ? Math.round((overrides.minYears + overrides.maxYears) / 2)
      : overrides.minYears ?? overrides.maxYears ?? client.yearsExperience ?? null;

  return {
    targetRoles: targetRolesRaw,
    targetRoleTokens: targetRolesRaw.map((r) => tokenize(r)),
    targetLocations,
    targetLocationsLower: targetLocations.map((l) => l.toLowerCase().trim()),
    targetCompanies: new Set(targetCompanies.map((c) => c.toLowerCase().trim())),
    blockedCompanies: new Set(blockedCompaniesRaw.map((c) => c.toLowerCase().trim())),
    skills: new Set(skills.map((s) => s.toLowerCase().trim())),
    workMode: (client.workMode ?? "any").toLowerCase(),
    yearsExperience: effectiveYears,
    minSalaryLpa: minSalary,
    maxSalaryLpa: client.maxSalaryLpa ?? null,
    clientLocation: client.location ?? null,
  };
}

interface ScoreResult {
  score: number;
  reason: string;
}

function scoreOne(job: ScrapedJob, ctx: ScoringContext): ScoreResult {
  const reasons: string[] = [];
  let score = 30; // base

  // Blocked company veto
  const companyLower = job.company.toLowerCase().trim();
  if (ctx.blockedCompanies.has(companyLower)) {
    return { score: 0, reason: `Blocked: ${job.company} is in blocked list` };
  }

  // 1. Title match (0..+35, bonus +5)
  const titleTokens = tokenize(job.jobTitle);
  let titleScore = 0;
  if (ctx.targetRoles.length > 0) {
    const titleLower = job.jobTitle.toLowerCase();
    let exactSubstring = false;
    let bestJaccard = 0;
    let bestRoleTokens: Set<string> | null = null;
    for (let i = 0; i < ctx.targetRoles.length; i++) {
      const role = ctx.targetRoles[i];
      const roleTokens = ctx.targetRoleTokens[i];
      if (!role || !roleTokens) continue;
      const roleLower = role.toLowerCase().trim();
      if (roleLower && titleLower.includes(roleLower)) {
        exactSubstring = true;
        bestRoleTokens = roleTokens;
        break;
      }
      const j = jaccard(titleTokens, roleTokens);
      if (j > bestJaccard) {
        bestJaccard = j;
        bestRoleTokens = roleTokens;
      }
    }
    if (exactSubstring) {
      titleScore = 35;
    } else {
      titleScore = Math.round(35 * bestJaccard);
    }
    // Bonus +5 if every role token is in title
    if (bestRoleTokens && bestRoleTokens.size > 0) {
      let allPresent = true;
      for (const t of bestRoleTokens) if (!titleTokens.has(t)) { allPresent = false; break; }
      if (allPresent && !exactSubstring) titleScore += 5;
    }
    titleScore = Math.min(40, Math.max(0, titleScore));
    if (titleScore > 0) reasons.push(`title +${titleScore}`);
  }
  score += titleScore;

  // 2. Seniority alignment (-25..+10)
  const clientBand = bandFromYears(ctx.yearsExperience);
  const jobBand = bandFromTitle(job.jobTitle);
  if (clientBand !== null && jobBand !== null) {
    const diff = Math.abs(clientBand - jobBand);
    if (diff === 0) {
      score += 10;
      reasons.push("seniority match +10");
    } else if (diff === 1) {
      score -= 10;
      reasons.push("seniority off-by-1 -10");
    } else {
      score -= 25;
      reasons.push("seniority mismatch -25");
    }
  }

  // 3. Location (-15..+15)
  const jobLocLower = (job.location ?? "").toLowerCase();
  let locScore = 0;
  let locReason = "";
  if (ctx.targetLocationsLower.length > 0 && jobLocLower) {
    const wantsRemote = ctx.targetLocationsLower.some((l) => l.includes("remote") || l.includes("anywhere"));
    const isRemoteJob = /\bremote\b|\bwfh\b|work from home/i.test(`${job.location ?? ""} ${job.jobTitle} ${job.jobDescription ?? ""}`);
    const exactCityMatch = ctx.targetLocationsLower.some((l) => {
      if (!l || l.includes("remote") || l.includes("anywhere")) return false;
      return jobLocLower.includes(l) || l.includes(jobLocLower);
    });
    if (exactCityMatch) {
      locScore = 15;
      locReason = "city match +15";
    } else if (isRemoteJob && (wantsRemote || ctx.workMode === "remote" || ctx.workMode === "any")) {
      locScore = 15;
      locReason = "remote match +15";
    } else if (wantsRemote || ctx.workMode === "remote") {
      locScore = 0;
      locReason = "global remote neutral";
    } else {
      const jobInIndia = INDIA_HINTS.some((h) => jobLocLower.includes(h));
      const clientWantsIndia = ctx.targetLocationsLower.some((l) => INDIA_HINTS.some((h) => l.includes(h))) ||
        (ctx.clientLocation && INDIA_HINTS.some((h) => ctx.clientLocation!.toLowerCase().includes(h)));
      if (jobInIndia && clientWantsIndia) {
        locScore = 5;
        locReason = "same country +5";
      } else {
        locScore = -15;
        locReason = "location off -15";
      }
    }
  }
  if (locReason) reasons.push(locReason);
  score += locScore;

  // 4. Work mode (-10..+5)
  const jobMode = detectWorkMode(job);
  if (ctx.workMode !== "any" && jobMode) {
    if (jobMode === ctx.workMode) {
      score += 5;
      reasons.push(`${jobMode} matches +5`);
    } else if (
      (ctx.workMode === "remote" && jobMode === "onsite") ||
      (ctx.workMode === "onsite" && jobMode === "remote")
    ) {
      score -= 10;
      reasons.push("work-mode conflict -10");
    }
  }

  // 5. Skills overlap (0..+20)
  if (ctx.skills.size > 0) {
    const descTokens = tokenize(`${job.jobTitle} ${job.jobDescription ?? ""}`);
    let hits = 0;
    for (const skill of ctx.skills) {
      const tokens = tokenize(skill);
      let allFound = tokens.size > 0;
      for (const t of tokens) if (!descTokens.has(t)) { allFound = false; break; }
      if (allFound) hits++;
    }
    const skillsScore = Math.min(20, hits * 3);
    if (skillsScore > 0) {
      score += skillsScore;
      reasons.push(`${hits} skills +${skillsScore}`);
    }
  }

  // 6. Target company (+12)
  if (ctx.targetCompanies.has(companyLower)) {
    score += 12;
    reasons.push("target company +12");
  }

  // 7. Salary (-10..+5)
  if (ctx.minSalaryLpa !== null && job.salaryRange) {
    const floor = parseSalaryFloor(job.salaryRange);
    if (floor !== null) {
      if (floor >= ctx.minSalaryLpa) {
        score += 5;
        reasons.push(`salary ${floor.toFixed(0)} LPA +5`);
      } else {
        score -= 10;
        reasons.push(`salary low (${floor.toFixed(0)}) -10`);
      }
    }
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  const reason = reasons.length > 0 ? reasons.join(", ") : "baseline scoring";
  return { score: finalScore, reason };
}

// Whether a job's location is acceptable given the client's target locations.
// Mirrors the location branch of scoreOne: only the hard "location off -15"
// case is a non-match. Remote-seekers and unjudgeable jobs count as a match so
// the strict filter never nukes legitimately-remote roles.
function locationMatch(job: ScrapedJob, ctx: ScoringContext): boolean {
  const jobLocLower = (job.location ?? "").toLowerCase();
  if (ctx.targetLocationsLower.length === 0 || !jobLocLower) return true;
  const wantsRemote = ctx.targetLocationsLower.some((l) => l.includes("remote") || l.includes("anywhere"));
  const isRemoteJob = /\bremote\b|\bwfh\b|work from home/i.test(
    `${job.location ?? ""} ${job.jobTitle} ${job.jobDescription ?? ""}`,
  );
  const exactCityMatch = ctx.targetLocationsLower.some((l) => {
    if (!l || l.includes("remote") || l.includes("anywhere")) return false;
    return jobLocLower.includes(l) || l.includes(jobLocLower);
  });
  if (exactCityMatch) return true;
  if (isRemoteJob && (wantsRemote || ctx.workMode === "remote" || ctx.workMode === "any")) return true;
  if (wantsRemote || ctx.workMode === "remote") return true;
  const jobInIndia = INDIA_HINTS.some((h) => jobLocLower.includes(h));
  const clientWantsIndia =
    ctx.targetLocationsLower.some((l) => INDIA_HINTS.some((h) => l.includes(h))) ||
    (ctx.clientLocation != null && INDIA_HINTS.some((h) => ctx.clientLocation!.toLowerCase().includes(h)));
  return jobInIndia && clientWantsIndia;
}

export function scoreJobs(
  jobs: ScrapedJob[],
  client: Client,
  overrides: ScanOverrides = {},
): ScoredJob[] {
  const ctx = buildContext(client, overrides);
  return jobs.map((j) => {
    const { score, reason } = scoreOne(j, ctx);
    return {
      ...j,
      matchScore: score,
      keywordScore: score,
      aiScore: null,
      matchReason: reason,
      locationMatched: locationMatch(j, ctx),
    };
  });
}
