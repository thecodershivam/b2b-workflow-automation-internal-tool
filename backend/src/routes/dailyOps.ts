import { Hono } from "hono";
import { prisma } from "../prisma";
import { serialize } from "../lib/serialize";
import { type AppEnv } from "../lib/middleware";
import { runJobScan } from "./jobScan";
import { enrichSingleDm, parseDecisionMakers } from "./enrich";
import {
  categorizeDM,
  getTemplate,
  renderTemplate,
  seniorityFromYears,
} from "../lib/templates";
import type { TemplateSlots } from "../lib/templates";

// ─── In-memory run tracking ─────────────────────────────────────────────────

interface RunProgress {
  current: number;
  total: number;
}

interface RunObject {
  runId: string;
  clientId: string;
  status: "scanning" | "enriching" | "queueing" | "done" | "failed";
  step: string;
  progress: RunProgress;
  jobsProcessed: number;
  emailsFound: number;
  outreachQueued: number;
  target: number;
  error?: string;
  startedAt: Date;
  completedAt?: Date;
}

const activeRuns = new Map<string, RunObject>();

// ─── Router ─────────────────────────────────────────────────────────────────

const router = new Hono<AppEnv>();

// GET /today — today's stats for all active clients
router.get("/today", async (c) => {
  const clients = await prisma.client.findMany({
    where: { status: "active" },
  });

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const statsArray = await Promise.all(
    clients.map(async (client) => {
      const [outreachQueuedToday, outreachSentToday, scanRuns] =
        await Promise.all([
          prisma.outreach.count({
            where: {
              clientId: client.id,
              createdAt: { gte: todayStart },
            },
          }),
          prisma.outreach.count({
            where: {
              clientId: client.id,
              sentAt: { gte: todayStart },
            },
          }),
          prisma.jobScanRun.findMany({
            where: {
              clientId: client.id,
              startedAt: { gte: todayStart },
              status: "done",
            },
            select: { savedCount: true },
          }),
        ]);

      const jobsScannedToday = scanRuns.reduce(
        (sum, r) => sum + r.savedCount,
        0
      );

      // Check for any active pipeline run for this client
      let lastRunStatus: string | null = null;
      for (const [, run] of activeRuns) {
        if (run.clientId === client.id) {
          lastRunStatus = run.status;
          break;
        }
      }

      return {
        clientId: client.id,
        clientName: client.fullName,
        clientRole: client.currentRole,
        clientAvatar: null as string | null,
        outreachQueuedToday,
        outreachSentToday,
        jobsScannedToday,
        target: 25,
        lastRunStatus,
      };
    })
  );

  return c.json({ data: statsArray });
});

// POST /run/:clientId — start pipeline for one client
router.post("/run/:clientId", async (c) => {
  const clientId = c.req.param("clientId");
  const user = c.get("user")!;

  const client = await prisma.client.findUnique({ where: { id: clientId } });
  if (!client) {
    return c.json(
      { error: { message: "Client not found", code: "NOT_FOUND" } },
      404
    );
  }

  const runId = crypto.randomUUID();

  const run: RunObject = {
    runId,
    clientId: client.id,
    status: "scanning",
    step: "Starting pipeline...",
    progress: { current: 0, total: 0 },
    jobsProcessed: 0,
    emailsFound: 0,
    outreachQueued: 0,
    target: 25,
    startedAt: new Date(),
  };

  activeRuns.set(runId, run);

  executeDailyPipeline(run, user.id).catch((err) => {
    console.error(
      `[DailyOps] Fatal pipeline error for client ${clientId}:`,
      err
    );
    run.status = "failed";
    run.error = err instanceof Error ? err.message : String(err);
    run.completedAt = new Date();
  });

  return c.json({ data: { runId } });
});

// GET /status/:runId — poll run status
router.get("/status/:runId", async (c) => {
  const runId = c.req.param("runId");
  const run = activeRuns.get(runId);

  if (!run) {
    return c.json(
      { error: { message: "Run not found", code: "NOT_FOUND" } },
      404
    );
  }

  return c.json({
    data: {
      ...run,
      startedAt: run.startedAt.toISOString(),
      completedAt: run.completedAt?.toISOString() ?? null,
    },
  });
});

// POST /run-all — start pipeline for all active clients
router.post("/run-all", async (c) => {
  const user = c.get("user")!;
  const clients = await prisma.client.findMany({
    where: { status: "active" },
  });

  const runs: Array<{ clientId: string; runId: string }> = [];

  for (const client of clients) {
    const runId = crypto.randomUUID();
    const run: RunObject = {
      runId,
      clientId: client.id,
      status: "scanning",
      step: "Waiting in queue...",
      progress: { current: 0, total: 0 },
      jobsProcessed: 0,
      emailsFound: 0,
      outreachQueued: 0,
      target: 25,
      startedAt: new Date(),
    };
    activeRuns.set(runId, run);
    runs.push({ clientId: client.id, runId });
  }

  // Process clients sequentially in background
  (async () => {
    for (const { runId } of runs) {
      const run = activeRuns.get(runId);
      if (!run) continue;
      try {
        await executeDailyPipeline(run, user.id);
      } catch (err) {
        console.error(
          `[DailyOps] Fatal pipeline error for client ${run.clientId}:`,
          err
        );
        run.status = "failed";
        run.error = err instanceof Error ? err.message : String(err);
        run.completedAt = new Date();
      }
    }
  })().catch(console.error);

  return c.json({ data: { runs } });
});

// ─── DM ranking ─────────────────────────────────────────────────────────────
// Decide which decision-makers to try first, and in what order, based on the
// client's seniority. The priority logic:
//   1. The job's own recruiter (whoever posted/owns THIS req) always wins.
//   2. Then talent-acquisition / HR people, matched to the client's level:
//      - Senior client  -> Head of Talent / HR Director / VP People first
//      - Mid client      -> TA Manager / Senior Recruiter first
//      - Early client    -> Recruiter / Associate / TA Partner first
//   3. Pure leadership (CTO/VP Eng/Founder) is the last resort.

type RankedDm = ReturnType<typeof parseDecisionMakers>[number];

type TaTier = "senior_ta" | "mid_ta" | "junior_ta" | "leadership" | "other";

// Classify a DM's title into a talent-acquisition seniority tier. Order
// matters: most senior patterns are checked first so "Director of Talent"
// lands in senior_ta, not junior_ta on the bare word "talent".
function classifyTaTier(title: string | null | undefined): TaTier {
  if (!title) return "other";
  const t = title.toLowerCase();

  // Senior TA / People leadership
  if (
    /\b(head\s+of\s+(talent|people|hr|recruit\w*)|(vp|svp|evp|chief)\s*(of\s+)?(talent|people|hr|human\s+resources)|chief\s+people|director\s+(of\s+)?(talent|recruit\w*|hr|people|human\s+resources)|talent\s+acquisition\s+(director|head|lead)|hr\s+director|people\s+director)\b/.test(
      t
    )
  ) {
    return "senior_ta";
  }

  // Mid TA — managers / senior recruiters / partners
  if (
    /\b(talent\s+acquisition\s+manager|recruit\w*\s+manager|hr\s+manager|hrbp|hr\s+business\s+partner|people\s+partner|senior\s+recruit\w*|lead\s+recruit\w*|principal\s+recruit\w*|talent\s+partner|people\s+ops\s+manager)\b/.test(
      t
    )
  ) {
    return "mid_ta";
  }

  // Junior TA — recruiters / sourcers / associates / coordinators
  if (
    /\b(recruit\w*|sourc(er|ing)|talent\s+acquisition|\bta\b|hr\s+(associate|executive|generalist|coordinator|specialist)|hiring\s+coordinator|people\s+ops|human\s+resources)\b/.test(
      t
    )
  ) {
    return "junior_ta";
  }

  // Leadership (non-HR exec — eng/product/founder)
  if (
    /\b(vp|svp|evp|chief|c[teofp]o|director|head\s+of|founder|co-?founder|general\s+partner|managing\s+partner)\b/.test(
      t
    )
  ) {
    return "leadership";
  }

  return "other";
}

// Per-seniority-band preferred ordering of TA tiers (lower index = tried first).
const TIER_ORDER_BY_BAND: Record<string, TaTier[]> = {
  senior: ["senior_ta", "mid_ta", "junior_ta", "leadership", "other"],
  mid: ["mid_ta", "junior_ta", "senior_ta", "leadership", "other"],
  early: ["junior_ta", "mid_ta", "senior_ta", "leadership", "other"],
  any: ["mid_ta", "junior_ta", "senior_ta", "leadership", "other"],
};

interface ScoredDm {
  dm: RankedDm;
  index: number; // original index in the job's DM array (for DB write-back)
  priority: number; // lower = try first
  tier: TaTier;
  isJobRecruiter: boolean;
}

// Rank a job's DMs for a client. Returns them sorted best-first.
function rankDmsForClient(
  dms: RankedDm[],
  seniorityBand: string
): ScoredDm[] {
  const tierOrder = TIER_ORDER_BY_BAND[seniorityBand] ?? TIER_ORDER_BY_BAND.any!;

  const scored: ScoredDm[] = dms.map((dm, index) => {
    // serper tags the recruiter who owns this specific job as "job_recruiter"
    const isJobRecruiter = dm.category === "job_recruiter";
    const tier = classifyTaTier(dm.title);
    const tierRank = tierOrder.indexOf(tier);
    // Job recruiter always floats to the very top (priority 0). Everyone else
    // is ranked by their TA tier position for this client's band (1..N).
    const priority = isJobRecruiter ? 0 : tierRank + 1;
    return { dm, index, priority, tier, isJobRecruiter };
  });

  scored.sort((a, b) => a.priority - b.priority);
  return scored;
}

// ─── Background pipeline ────────────────────────────────────────────────────

async function executeDailyPipeline(
  run: RunObject,
  csmId: string
): Promise<void> {
  try {
    const client = await prisma.client.findUnique({
      where: { id: run.clientId },
    });
    if (!client) {
      run.status = "failed";
      run.error = "Client not found";
      run.completedAt = new Date();
      return;
    }

    // 1. CHECK QUOTA
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const todayCount = await prisma.outreach.count({
      where: {
        clientId: client.id,
        createdAt: { gte: todayStart },
      },
    });

    const remaining = 25 - todayCount;
    if (remaining <= 0) {
      run.status = "done";
      run.step = "Daily quota of 25 already reached";
      run.completedAt = new Date();
      return;
    }

    // 2. SCAN JOBS
    run.status = "scanning";
    run.step = "Scanning job boards...";

    const scanRun = await prisma.jobScanRun.create({
      data: {
        clientId: client.id,
        platforms: JSON.stringify(["jsearch"]),
        status: "running",
      },
    });

    await runJobScan(
      scanRun.id,
      client,
      {
        clientId: client.id,
        platforms: ["jsearch"],
        maxPerPlatform: 25,
        postedWithinDays: 7,
        minScore: 25,
        maxResults: 50,
        useAiRerank: false,
      },
      csmId
    );

    // Re-read scan result for stats
    const scanResult = await prisma.jobScanRun.findUnique({
      where: { id: scanRun.id },
    });
    run.jobsProcessed = scanResult?.savedCount ?? 0;

    // 3. GET UNPROCESSED JOBS
    run.status = "enriching";
    run.step = "Finding decision maker emails...";

    const unprocessedJobs = await prisma.jobMatch.findMany({
      where: {
        clientId: client.id,
        status: "new",
        outreaches: { none: {} },
      },
      orderBy: { matchScore: "desc" },
      take: remaining + 10,
    });

    if (unprocessedJobs.length === 0) {
      run.status = "done";
      run.step = "No new jobs to process";
      run.completedAt = new Date();
      return;
    }

    // 4. ENRICH & QUEUE
    run.status = "queueing";
    run.step = "Generating outreach emails...";
    run.progress = { current: 0, total: Math.min(unprocessedJobs.length, remaining) };

    let queued = 0;

    const seniorityBand = seniorityFromYears(client.yearsExperience);
    // How many DMs we'll attempt to enrich per job before giving up. Caps
    // worst-case credit spend (each failed DM can cost a few GT credits).
    const MAX_DMS_PER_JOB = 3;

    for (const job of unprocessedJobs) {
      if (queued >= remaining) break;

      // a. Parse + rank decision makers (job recruiter first, then TA people
      //    matched to the client's seniority, leadership last).
      const dms = parseDecisionMakers(job.decisionMakers);
      if (dms.length === 0) continue;
      const ranked = rankDmsForClient(dms, seniorityBand);

      // b. Reuse any DM that already has an email (zero credits), preferring
      //    the highest-priority one.
      let dmWithEmail = ranked.find((r) => r.dm.email)?.dm;

      // c. Otherwise walk the ranked DMs and enrich up to MAX_DMS_PER_JOB,
      //    stopping the moment we find an email.
      if (!dmWithEmail) {
        let creditsExhausted = false;
        const toTry = ranked
          .filter((r) => !r.dm.email)
          .slice(0, MAX_DMS_PER_JOB);

        for (let attempt = 0; attempt < toTry.length; attempt++) {
          const candidate = toTry[attempt]!;
          console.log(
            `[DailyOps] ${client.fullName} (${seniorityBand}) | "${job.jobTitle}" @ ${job.company} | ` +
              `DM attempt ${attempt + 1}/${toTry.length}: ${candidate.dm.name} ` +
              `(${candidate.dm.title ?? "?"}, tier=${candidate.tier}${candidate.isJobRecruiter ? "/job_recruiter" : ""}, prio=${candidate.priority})`
          );

          const enrichResult = await enrichSingleDm(
            candidate.dm,
            job.company,
            "quick",
            job.companyDomain ?? null
          );

          if (enrichResult.error === "credits_exhausted") {
            creditsExhausted = true;
            break;
          }

          if (enrichResult.foundEmail) {
            run.emailsFound++;
            // Write the enriched DM back into the job's DM array by its
            // original index so we don't lose other DMs / their order.
            dms[candidate.index] = enrichResult.dm;
            await prisma.jobMatch.update({
              where: { id: job.id },
              data: { decisionMakers: JSON.stringify(dms) },
            });
            dmWithEmail = enrichResult.dm;
            console.log(
              `[DailyOps] -> email found for ${enrichResult.dm.name} via ${enrichResult.dm.enrichmentMethod ?? "?"}`
            );
            break;
          }
        }

        if (creditsExhausted) {
          run.step = "Enrichment credits exhausted, stopping";
          break;
        }
      }

      // d. If a DM has an email, generate outreach
      if (dmWithEmail?.email) {
        const dmCategory = categorizeDM(dmWithEmail.title);

        const template = await getTemplate({
          kind: "dm_variant",
          dmCategory,
          clientId: client.id,
          seniorityBand,
        });

        if (template) {
          const targetFirstName =
            dmWithEmail.name?.split(/\s+/)[0] ?? dmWithEmail.name ?? "";

          const slots: TemplateSlots = {
            candidate_name: client.fullName,
            candidate_role: client.currentRole ?? "professional",
            candidate_company: client.currentCompany ?? "",
            target_first_name: targetFirstName,
            target_name: dmWithEmail.name ?? "",
            target_title: dmWithEmail.title ?? "",
            target_company: job.company,
            job_title: job.jobTitle,
          };

          const subject = renderTemplate(template.subjectTemplate, slots);
          const body = renderTemplate(template.bodyTemplate, slots);

          await prisma.outreach.create({
            data: {
              clientId: client.id,
              jobMatchId: job.id,
              channel: "email",
              targetName: dmWithEmail.name ?? "Unknown",
              targetTitle: dmWithEmail.title ?? null,
              targetCompany: job.company,
              targetEmail: dmWithEmail.email,
              subject,
              message: body,
              status: "queued",
            },
          });

          queued++;
          run.outreachQueued = queued;
        }
      }

      // e. Update progress
      run.progress.current++;
      run.step = `Processing job ${run.progress.current}/${run.progress.total}...`;
    }

    // 5. LOG ACTIVITY
    await prisma.activity.create({
      data: {
        clientId: client.id,
        csmId,
        type: "daily_ops",
        title: `Daily ops: ${run.outreachQueued} emails queued`,
        description: `Scanned ${run.jobsProcessed} jobs, found ${run.emailsFound} new emails, queued ${run.outreachQueued} outreach messages.`,
      },
    });

    // 6. MARK DONE
    run.status = "done";
    run.step = `Complete: ${run.outreachQueued} emails queued`;
    run.completedAt = new Date();
  } catch (err) {
    console.error(
      `[DailyOps] Pipeline error for client ${run.clientId}:`,
      err
    );
    run.status = "failed";
    run.error = err instanceof Error ? err.message : String(err);
    run.completedAt = new Date();
  }
}

export { router as dailyOpsRouter };
