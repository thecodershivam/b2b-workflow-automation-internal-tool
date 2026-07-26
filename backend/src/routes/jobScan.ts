import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { prisma } from "../prisma";
import { serialize } from "../lib/serialize";
import { type AppEnv } from "../lib/middleware";
import {
  scrapeLinkedin,
  scrapeIndeed,
  scrapeNaukri,
  scrapeWellfound,
  scrapeRemoteOK,
  scrapeGlassdoor,
  scrapeInternshala,
  isScraperApiConfigured,
  isGlobalRemoteClient,
  type ScrapedJob,
} from "../lib/apifyJobs";
import { scrapeJSearch, isJSearchConfigured } from "../lib/jsearch";
import {
  findDecisionMakers,
  isSerperConfigured,
  type DecisionMakerResult,
} from "../lib/serper";
import { buildSearchRoles } from "../lib/searchQuery";
import {
  AI_PARSE_MODEL,
  chatCompletion,
  extractJson,
  isAiConfigured,
} from "../lib/openai";
import {
  scoreJobs,
  extractSkillsFromCv,
  getSeniorityLabel,
  gateJobs,
  type ScoredJob,
  type ScanOverrides,
} from "../lib/jobScorer";
import type { Client } from "@prisma/client";

const router = new Hono<AppEnv>();

// Per-scan filter overrides. Every field is optional — anything left out falls
// back to the client profile. Sending `titles: []` means "use client profile";
// to opt out of title filtering entirely the frontend must omit the field.
const ScanFiltersSchema = z.object({
  titles: z.array(z.string().trim().min(1)).optional(),
  titleAliases: z.array(z.string().trim().min(1)).optional(),
  matchMode: z.enum(["exact_smart", "loose"]).optional(),
  locations: z.array(z.string().trim().min(1)).optional(),
  excludeTitleKeywords: z.array(z.string().trim().min(1)).optional(),
  excludeCompanies: z.array(z.string().trim().min(1)).optional(),
  minYears: z.number().int().min(0).max(40).nullable().optional(),
  maxYears: z.number().int().min(0).max(40).nullable().optional(),
  minSalaryLpa: z.number().min(0).max(500).nullable().optional(),
  // When true, drop jobs whose location doesn't match any target location
  // (remote roles still count when the client is open to remote). Opt-in so the
  // default broad behaviour is preserved.
  strictLocation: z.boolean().optional(),
});

export const ScanRequestSchema = z.object({
  clientId: z.string(),
  platforms: z
    .array(z.enum(["linkedin", "indeed", "naukri", "wellfound", "remoteok", "glassdoor", "internshala", "jsearch"]))
    .min(1)
    .default(["linkedin", "indeed", "naukri", "wellfound", "remoteok", "glassdoor", "internshala"]),
  maxPerPlatform: z.number().int().min(5).max(40).default(25),
  postedWithinDays: z.number().int().min(7).max(90).default(30),
  minScore: z.number().int().min(0).max(100).default(25),
  maxResults: z.number().int().min(10).max(200).default(75),
  useAiRerank: z.boolean().default(true),
  filters: ScanFiltersSchema.optional(),
});

// POST /api/jobs/scan – start background scan
router.post("/scan", zValidator("json", ScanRequestSchema), async (c) => {
  const body = c.req.valid("json");
  const user = c.get("user")!;

  if (!isScraperApiConfigured()) {
    return c.json(
      { error: { message: "APIFY_API_KEY is required for job scraping", code: "MISSING_KEY" } },
      400
    );
  }
  if (!isAiConfigured()) {
    console.warn("[JobScan] ANTHROPIC_API_KEY not configured — scanning with keyword scoring only");
  }

  const client = await prisma.client.findUnique({ where: { id: body.clientId } });
  if (!client) {
    return c.json({ error: { message: "Client not found", code: "NOT_FOUND" } }, 404);
  }

  const run = await prisma.jobScanRun.create({
    data: {
      clientId: client.id,
      platforms: JSON.stringify(body.platforms),
      status: "running",
    },
  });

  // Fire background processing without awaiting
  runJobScan(run.id, client, body, user.id).catch(async (err) => {
    console.error("[JobScan] Fatal error:", err);
    await prisma.jobScanRun
      .update({
        where: { id: run.id },
        data: { status: "failed", error: String(err).slice(0, 500), finishedAt: new Date() },
      })
      .catch(console.error);
  });

  return c.json({ data: { runId: run.id, status: "running" } });
});

// GET /api/jobs/scan/:runId – poll run status
router.get("/scan/:runId", async (c) => {
  const run = await prisma.jobScanRun.findUnique({
    where: { id: c.req.param("runId") },
    include: {
      jobs: {
        orderBy: { createdAt: "desc" },
        take: 100,
        include: {
          client: { select: { id: true, fullName: true } },
          _count: { select: { outreaches: true } },
        },
      },
    },
  });
  if (!run) {
    return c.json({ error: { message: "Run not found", code: "NOT_FOUND" } }, 404);
  }
  return c.json({
    data: {
      ...serialize(run),
      platforms: parseArr(run.platforms),
      jobs: run.jobs.map((j) => ({ ...serialize(j), outreachCount: j._count.outreaches })),
    },
  });
});

// GET /api/jobs/scans?clientId= – scan history
router.get("/scans", async (c) => {
  const clientId = c.req.query("clientId");
  if (!clientId) {
    return c.json({ error: { message: "clientId required", code: "BAD_REQUEST" } }, 400);
  }
  const runs = await prisma.jobScanRun.findMany({
    where: { clientId },
    orderBy: { startedAt: "desc" },
    take: 20,
  });
  return c.json({
    data: runs.map((r) => ({ ...serialize(r), platforms: parseArr(r.platforms) })),
  });
});

// POST /api/jobs/backfill-dms – enrich missing decision makers for existing jobs
router.post("/backfill-dms", zValidator("json", z.object({ clientId: z.string() })), async (c) => {
  const { clientId } = c.req.valid("json");

  if (!isSerperConfigured()) {
    return c.json({ error: { message: "SERPER_API_KEY required", code: "MISSING_KEY" } }, 400);
  }

  const allJobs = await prisma.jobMatch.findMany({
    where: { clientId },
    orderBy: { matchScore: "desc" },
  });

  const jobs = allJobs.filter((j) => {
    if (!j.decisionMakers) return true;
    try {
      const dms = JSON.parse(j.decisionMakers) as unknown[];
      return !Array.isArray(dms) || dms.length === 0;
    } catch {
      return true;
    }
  });

  if (jobs.length === 0) {
    return c.json({ data: { enriched: 0, total: 0 } });
  }

  console.log(`[Backfill] Enriching ${jobs.length} jobs without DMs for client ${clientId}`);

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
      console.error(`[Backfill] DM enrichment failed for ${job.company}:`, e);
    }
  }

  return c.json({ data: { enriched, total: jobs.length } });
});

// ─── helpers ───────────────────────────────────────────────────────────────

function parseArr(s: string | null): string[] {
  if (!s) return [];
  try {
    return JSON.parse(s) as string[];
  } catch {
    return [];
  }
}

interface PipelineJob extends ScoredJob {
  decisionMakers?: DecisionMakerResult[];
  emailSubject?: string;
  emailBody?: string;
}

// ─── background scan ───────────────────────────────────────────────────────

export async function runJobScan(
  runId: string,
  client: Client,
  params: z.infer<typeof ScanRequestSchema>,
  csmId: string
): Promise<void> {
  // Effective filters: per-scan overrides win, otherwise fall back to client
  // profile. `titles` and `locations` are special — empty arrays still defer
  // to the client profile so the CSM can "clear" a field without losing the
  // default.
  const filters = params.filters ?? {};
  const overrides: ScanOverrides = {
    titles: filters.titles,
    titleAliases: filters.titleAliases,
    matchMode: filters.matchMode ?? "exact_smart",
    locations: filters.locations,
    excludeTitleKeywords: filters.excludeTitleKeywords,
    excludeCompanies: filters.excludeCompanies,
    minYears: filters.minYears ?? undefined,
    maxYears: filters.maxYears ?? undefined,
    minSalaryLpa: filters.minSalaryLpa ?? undefined,
  };

  const profileRoles = parseArr(client.targetRoles);
  const profileLocations = parseArr(client.targetLocations);
  const effectiveTitles =
    filters.titles && filters.titles.length > 0 ? filters.titles : profileRoles;
  const baseRoles = effectiveTitles.length
    ? effectiveTitles
    : [client.currentRole ?? "Software Engineer"];
  // For Apify we still pass *one* primary phrase per platform (most actors
  // only accept a single keyword input). We use the FIRST title verbatim and
  // rely on the post-scrape gate for the rest.
  const effectiveRoles = buildSearchRoles(baseRoles, client.yearsExperience);
  const effectiveLocs =
    filters.locations && filters.locations.length > 0
      ? filters.locations
      : profileLocations.length
        ? profileLocations
        : client.location
          ? [client.location]
          : ["India"];

  const isGlobal = isGlobalRemoteClient(effectiveLocs, client.workMode);
  const effectiveMaxPerPlatform = isGlobal
    ? Math.max(params.maxPerPlatform, 40)
    : params.maxPerPlatform;

  const scrapeOpts = {
    exactPhrase: overrides.matchMode === "exact_smart",
    minYears: overrides.minYears,
    maxYears: overrides.maxYears,
    isGlobal,
  };

  console.log(
    `[JobScan ${runId}] Starting: ${params.platforms.join(",")} for ${client.fullName} ` +
      `(roles: ${effectiveRoles.join(", ")}, mode: ${overrides.matchMode}, ` +
      `exp: ${overrides.minYears ?? "?"}-${overrides.maxYears ?? "?"}yr, ` +
      `global: ${isGlobal}, maxPerPlatform: ${effectiveMaxPerPlatform})`,
  );

  // 1. Scrape all platforms in parallel
  const platformPromises: Promise<ScrapedJob[]>[] = [];

  for (const platform of params.platforms) {
    if (platform === "linkedin" && isScraperApiConfigured()) {
      platformPromises.push(
        scrapeLinkedin(
          effectiveRoles,
          effectiveLocs,
          effectiveMaxPerPlatform,
          client.yearsExperience,
          scrapeOpts,
        ).catch((e) => {
          console.error("[JobScan] LinkedIn failed:", (e as Error).message);
          return [];
        }),
      );
    } else if (platform === "indeed" && isScraperApiConfigured()) {
      platformPromises.push(
        scrapeIndeed(effectiveRoles, effectiveLocs, effectiveMaxPerPlatform, scrapeOpts).catch(
          (e) => {
            console.error("[JobScan] Indeed failed:", (e as Error).message);
            return [];
          },
        ),
      );
    } else if (platform === "naukri" && isScraperApiConfigured()) {
      platformPromises.push(
        scrapeNaukri(
          effectiveRoles,
          effectiveLocs,
          effectiveMaxPerPlatform,
          client.yearsExperience,
          scrapeOpts,
        ).catch((e) => {
          console.error("[JobScan] Naukri failed:", (e as Error).message);
          return [];
        }),
      );
    } else if (platform === "wellfound" && isScraperApiConfigured()) {
      platformPromises.push(
        scrapeWellfound(
          effectiveRoles,
          effectiveLocs,
          effectiveMaxPerPlatform,
          scrapeOpts,
        ).catch((e) => {
          console.error("[JobScan] Wellfound failed:", (e as Error).message);
          return [];
        }),
      );
    } else if (platform === "remoteok" && isScraperApiConfigured()) {
      platformPromises.push(
        scrapeRemoteOK(effectiveRoles, effectiveMaxPerPlatform, scrapeOpts).catch((e) => {
          console.error("[JobScan] RemoteOK failed:", (e as Error).message);
          return [];
        }),
      );
    } else if (platform === "glassdoor" && isScraperApiConfigured()) {
      platformPromises.push(
        scrapeGlassdoor(effectiveRoles, effectiveLocs, effectiveMaxPerPlatform, scrapeOpts).catch(
          (e) => {
            console.error("[JobScan] Glassdoor failed:", (e as Error).message);
            return [];
          },
        ),
      );
    } else if (platform === "internshala" && isScraperApiConfigured()) {
      platformPromises.push(
        scrapeInternshala(effectiveRoles, effectiveLocs, effectiveMaxPerPlatform, scrapeOpts).catch(
          (e) => {
            console.error("[JobScan] Internshala failed:", (e as Error).message);
            return [];
          },
        ),
      );
    } else if (platform === "jsearch" && isJSearchConfigured()) {
      platformPromises.push(
        scrapeJSearch(
          effectiveRoles,
          effectiveLocs,
          effectiveMaxPerPlatform,
          scrapeOpts,
          params.postedWithinDays,
        ).catch((e) => {
          console.error("[JobScan] JSearch failed:", (e as Error).message);
          return [];
        }),
      );
    }
  }

  const platformResults = await Promise.all(platformPromises);
  const allJobs: ScrapedJob[] = platformResults.flat();

  console.log(`[JobScan ${runId}] Raw jobs: ${allJobs.length}`);
  await prisma.jobScanRun.update({ where: { id: runId }, data: { rawCount: allJobs.length } });

  if (allJobs.length === 0) {
    await prisma.jobScanRun.update({
      where: { id: runId },
      data: { status: "done", savedCount: 0, finishedAt: new Date() },
    });
    return;
  }

  // 2. Deduplicate by company+title
  const seen = new Set<string>();
  const unique: ScrapedJob[] = [];
  for (const j of allJobs) {
    const key = `${j.company.toLowerCase().trim()}|${j.jobTitle.toLowerCase().trim()}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(j);
    }
  }
  console.log(`[JobScan ${runId}] Unique after dedup: ${unique.length}`);

  // 2b. Hard title gate — drops anything that doesn't match the CSM's title
  // phrases (or client profile fallback) and anything from excluded companies
  // / containing excluded title keywords. Cuts noise before scoring + AI rerank.
  let gated = gateJobs(unique, client, overrides);
  console.log(
    `[JobScan ${runId}] Title gate: kept ${gated.kept.length}, dropped ${gated.droppedByTitle} by title, ${gated.droppedByCompany} by company`,
  );

  // Volume safety net: if the strict gate kept zero jobs while there were a
  // meaningful number of raw results, automatically retry with the looser
  // token-presence gate. We never want to come back to a CSM with "0 jobs
  // scanned" when 40+ titles were actually scraped — the gate is supposed to
  // narrow noise, not block everything. We log the relaxation clearly so the
  // CSM understands the results came from the loose pass.
  if (gated.kept.length === 0 && unique.length >= 10 && overrides.matchMode !== "loose") {
    console.log(
      `[JobScan ${runId}] Strict gate produced 0 hits from ${unique.length} raw — relaxing to loose mode and retrying`,
    );
    const looseOverrides = { ...overrides, matchMode: "loose" as const };
    gated = gateJobs(unique, client, looseOverrides);
    console.log(
      `[JobScan ${runId}] Loose fallback gate: kept ${gated.kept.length}, dropped ${gated.droppedByTitle} by title, ${gated.droppedByCompany} by company`,
    );
  }

  // 3. Deterministic keyword scoring (always runs)
  const scored: PipelineJob[] = scoreJobs(gated.kept, client, overrides);

  // 3b. Optional strict-location filter — hard-drop jobs that don't match any
  // target location (remote still counts when the client is open to it). Off by
  // default; only narrows when the CSM explicitly asks for it.
  let locationFiltered = scored;
  if (filters.strictLocation) {
    locationFiltered = scored.filter((j) => j.locationMatched);
    console.log(
      `[JobScan ${runId}] Strict location filter: kept ${locationFiltered.length} of ${scored.length} (dropped ${scored.length - locationFiltered.length} off-location)`,
    );
  }

  const passing = locationFiltered
    .filter((j) => j.matchScore >= params.minScore)
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, params.maxResults);
  console.log(`[JobScan ${runId}] After keyword scoring (>=${params.minScore}): ${passing.length} of ${scored.length}`);

  // 4. Optional AI re-rank on top jobs (never gates inclusion)
  if (params.useAiRerank && isAiConfigured() && passing.length > 0) {
    const rerankCount = Math.min(40, passing.length);
    const toRerank = passing.slice(0, rerankCount);
    const aiResults = await aiRerankJobs(toRerank, client);
    if (aiResults) {
      for (let i = 0; i < toRerank.length; i++) {
        const job = toRerank[i];
        const ai = aiResults[i];
        if (job && ai && typeof ai.score === "number") {
          job.aiScore = ai.score;
          const blended = Math.round(0.6 * job.keywordScore + 0.4 * ai.score);
          job.matchScore = blended;
          if (ai.reason) {
            job.matchReason = `${job.matchReason ?? ""} | AI: ${ai.reason}`.trim();
          }
        }
      }
      // Re-sort after blending
      passing.sort((a, b) => b.matchScore - a.matchScore);
      console.log(`[JobScan ${runId}] AI re-rank applied to ${rerankCount} jobs`);
    }
  }

  const topJobs = passing;

  // 5. Enrich decision makers (all top jobs, in parallel batches)
  if (isSerperConfigured()) {
    await Promise.all(
      topJobs.map(async (job) => {
        try {
          const dms = await findDecisionMakers(job.company, job.jobTitle, job.location);
          if (dms.length > 0) job.decisionMakers = dms;
        } catch (e) {
          console.error(`[JobScan] DM enrichment failed for ${job.company}:`, e);
        }
      })
    );
  }

  const dmTotal = topJobs.reduce((sum, j) => sum + (j.decisionMakers?.length ?? 0), 0);
  const jobsWithDms = topJobs.filter((j) => (j.decisionMakers?.length ?? 0) > 0).length;
  console.log(`[JobScan ${runId}] DM enrichment: ${dmTotal} contacts found across ${jobsWithDms}/${topJobs.length} jobs (serper configured: ${isSerperConfigured()})`);

  // 6. Skip only jobs the user has already acted on (has an Outreach)
  const acted = await prisma.jobMatch.findMany({
    where: { clientId: client.id, outreaches: { some: {} } },
    select: { jobTitle: true, company: true },
  });
  const actedKeys = new Set(
    acted.map((j) => `${j.company.toLowerCase().trim()}|${j.jobTitle.toLowerCase().trim()}`)
  );
  const toSave = topJobs.filter(
    (j) => !actedKeys.has(`${j.company.toLowerCase().trim()}|${j.jobTitle.toLowerCase().trim()}`)
  );
  console.log(`[JobScan ${runId}] After excluding outreached: ${toSave.length} of ${topJobs.length}`);

  // 7. Persist to DB
  const saved = await Promise.all(
    toSave.map((j) =>
      prisma.jobMatch.create({
        data: {
          clientId: client.id,
          scanRunId: runId,
          jobTitle: j.jobTitle,
          company: j.company,
          location: j.location,
          jobUrl: j.jobUrl,
          jobDescription: j.jobDescription,
          salaryRange: j.salaryRange,
          source: j.source,
          matchScore: j.matchScore,
          matchReason: j.matchReason,
          keywordScore: j.keywordScore,
          aiScore: j.aiScore,
          decisionMakers: j.decisionMakers ? JSON.stringify(j.decisionMakers) : null,
          emailSubject: j.emailSubject ?? null,
          emailBody: j.emailBody ?? null,
          isAiGenerated: false,
        },
      })
    )
  );

  await prisma.activity.create({
    data: {
      clientId: client.id,
      csmId,
      type: "jobs_found",
      title: `Job scan complete: ${saved.length} new roles`,
      description: `Scanned ${allJobs.length} listings from ${params.platforms.join(", ")}, saved ${saved.length} opportunities.`,
    },
  });

  await prisma.jobScanRun.update({
    where: { id: runId },
    data: { status: "done", savedCount: saved.length, finishedAt: new Date() },
  });

  console.log(`[JobScan ${runId}] Done. Saved ${saved.length} jobs.`);
}

// ─── AI re-ranker (optional layer on top of keyword scoring) ──────────────

interface AiRerankResult {
  score: number;
  reason: string | null;
}

async function aiRerankJobs(jobs: ScoredJob[], client: Client): Promise<AiRerankResult[] | null> {
  if (!isAiConfigured() || jobs.length === 0) return null;

  const skills = extractSkillsFromCv(client);
  const targetCompanies = parseArr(client.targetCompanies);
  const seniority = getSeniorityLabel(client.yearsExperience);

  const jobList = jobs
    .map(
      (j, i) =>
        `${i + 1}. "${j.jobTitle}" at ${j.company} (${j.location ?? "India"})\n   ${(j.jobDescription ?? "").slice(0, 400)}`
    )
    .join("\n\n");

  try {
    const text = await chatCompletion({
      model: AI_PARSE_MODEL,
      maxTokens: 4000,
      system: `You re-rank job-candidate fit for Indian professionals. These jobs have already passed a keyword filter — your job is to add nuanced quality scoring on top. Return valid JSON.

SCORING RUBRIC (0-100, be reasonable not overly strict):
- Base 60. Boost for clear role+seniority+skills alignment. Reduce for obvious mismatches.
- Candidate is ${seniority} with ${client.yearsExperience ?? "?"} years experience.
- Strong title+seniority match: 75-95
- Decent fit with minor gaps: 55-75
- Weak fit but possible stretch: 35-55
- Clear mismatch: 15-35`,
      prompt: `Re-rank these ${jobs.length} pre-filtered jobs for this candidate:

CANDIDATE PROFILE:
- Current: ${client.currentRole ?? "Professional"} at ${client.currentCompany ?? "Company"}
- Experience: ${client.yearsExperience ?? "?"} years (${seniority})
- Location: ${client.location ?? "India"}
- Work mode: ${client.workMode ?? "any"}
- Target roles: ${parseArr(client.targetRoles).join(", ") || "open"}
- Target industries: ${parseArr(client.targetIndustries).join(", ") || "any"}
- Target locations: ${parseArr(client.targetLocations).join(", ") || "India"}
- Target companies: ${targetCompanies.join(", ") || "any"}
- Salary range: ${client.minSalaryLpa ?? "?"}–${client.maxSalaryLpa ?? "?"} LPA
- Key skills: ${skills.slice(0, 20).join(", ") || "not specified"}

JOBS TO SCORE:
${jobList}

Return JSON: {"scores":[{"index":1,"score":78,"reason":"One sentence."},...]}
One entry per job (index 1 to ${jobs.length}). ALWAYS include a reason.`,
    });

    const parsed = extractJson<{ scores: Array<{ index: number; score: number; reason?: string }> }>(text);

    return jobs.map((job, i) => {
      const entry = parsed.scores.find((s) => s.index === i + 1);
      return {
        score: entry?.score ?? job.keywordScore,
        reason: entry?.reason ?? null,
      };
    });
  } catch (e) {
    console.error("[JobScan] AI re-rank failed (keeping keyword scores):", e);
    return null;
  }
}

export { router as jobScanRouter };
