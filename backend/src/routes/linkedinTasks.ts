import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { prisma } from "../prisma";
import { serialize } from "../lib/serialize";
import { type AppEnv } from "../lib/middleware";
import {
  AI_REASONING_MODEL,
  chatCompletion,
  extractJson,
  isAiConfigured,
} from "../lib/openai";
import { seniorityFromYears } from "../lib/templates";
import { parseDecisionMakers } from "./enrich";
import {
  CreateLinkedinTaskSchema,
  UpdateLinkedinTaskSchema,
} from "../types";

const router = new Hono<AppEnv>();

// Conservative daily cap on connection requests — widely considered safe for
// most LinkedIn accounts. Hard-coded for Phase 4; can become per-client later.
const DAILY_CONNECT_LIMIT = 20;

// Drafting one note per DM via a single batched AI call keeps cost to ~1 call
// per client per generation. Bound the batch so the prompt stays small.
const MAX_DRAFT_BATCH = DAILY_CONNECT_LIMIT;

// Per-client in-flight lock. Generation runs a multi-second AI call, so a user
// who clicks "Generate" twice (or two CSMs at once) could otherwise both read an
// empty task set and double-create everyone. Reject the second call instead.
const generating = new Set<string>();

function todayStart(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

// Strip em/en dashes — the user forbids them in any outward-facing copy.
function stripEmDashes(s: string): string {
  return s.replace(/—/g, ", ").replace(/–/g, ", ").replace(/ -- /g, ", ");
}

// Stable identity for a target so we don't re-create a task for someone the
// client already has queued. Prefer the LinkedIn URL; fall back to name+company.
function targetKey(name: string, company: string | null, linkedin: string | null): string {
  if (linkedin) return `li:${linkedin.trim().toLowerCase().replace(/\/$/, "")}`;
  return `nc:${name.trim().toLowerCase()}|${(company ?? "").trim().toLowerCase()}`;
}

interface DraftTarget {
  name: string;
  title: string | null;
  company: string | null;
  jobTitle: string | null;
}

interface DraftedNote {
  connectionNote: string;
  firstMessage: string;
}

// Template fallback so generation never hard-fails when AI is unavailable.
function fallbackDraft(t: DraftTarget, clientName: string, clientRole: string | null): DraftedNote {
  const firstName = t.name.split(/\s+/)[0] ?? t.name;
  const roleBit = clientRole ? ` ${clientRole}` : "";
  return {
    connectionNote: stripEmDashes(
      `Hi ${firstName}, I came across your work${t.company ? ` at ${t.company}` : ""} and would love to connect. I'm a${roleBit} exploring opportunities in your space.`
    ).slice(0, 300),
    firstMessage: stripEmDashes(
      `Hi ${firstName}, thanks for connecting. I'm ${clientName}, a${roleBit}. ${
        t.jobTitle ? `I noticed the ${t.jobTitle} opening and ` : ""
      }I'd love a quick chat about how I could contribute to your team. Open to a short call this week?`
    ),
  };
}

// One Sonnet call drafts a personalized note + first message for every target.
async function draftNotes(
  targets: DraftTarget[],
  client: { fullName: string; currentRole: string | null; currentCompany: string | null; targetRoles: string[]; seniorityBand: string }
): Promise<DraftedNote[]> {
  if (targets.length === 0) return [];

  if (!isAiConfigured()) {
    return targets.map((t) => fallbackDraft(t, client.fullName, client.currentRole));
  }

  const targetList = targets
    .map(
      (t, i) =>
        `${i + 1}. ${t.name}${t.title ? ` — ${t.title}` : ""}${t.company ? ` @ ${t.company}` : ""}${
          t.jobTitle ? ` (re: their "${t.jobTitle}" opening)` : ""
        }`
    )
    .join("\n");

  try {
    const text = await chatCompletion({
      model: AI_REASONING_MODEL,
      maxTokens: 4000,
      cacheSystem: true,
      system:
        "You write short, warm, specific LinkedIn outreach for a job seeker reaching out to recruiters and hiring leaders. " +
        "ABSOLUTE RULES: (1) Never use em dashes or en dashes — use commas or periods. (2) No buzzwords (passionate, results-driven, synergy, rockstar, ninja, guru). " +
        "(3) Connection notes must be under 300 characters (LinkedIn's hard limit). (4) Sound human and direct, never templated. Return ONLY valid JSON.",
      prompt: `Draft LinkedIn outreach for this candidate reaching out to the people below.

=== CANDIDATE ===
Name: ${client.fullName}
Current role: ${client.currentRole ?? "N/A"}${client.currentCompany ? ` at ${client.currentCompany}` : ""}
Target roles: ${client.targetRoles.join(", ") || "N/A"}
Seniority: ${client.seniorityBand}

=== PEOPLE TO REACH (in order) ===
${targetList}

=== TASK ===
For EACH person, in the same order, produce:
- "connectionNote": the note attached to a connection request. Under 300 chars. Reference the person or their company specifically. First-person, from the candidate.
- "firstMessage": a slightly longer message (2-4 sentences) to send AFTER they accept. Introduce the candidate, tie to the role/company, and end with a soft ask for a short chat.

Return ONLY a JSON array of length ${targets.length}, element i for person i:
[{ "connectionNote": string, "firstMessage": string }]`,
    });

    const parsed = extractJson<DraftedNote[] | { notes: DraftedNote[] }>(text);
    const arr: DraftedNote[] = Array.isArray(parsed)
      ? parsed
      : Array.isArray((parsed as { notes?: DraftedNote[] }).notes)
        ? (parsed as { notes: DraftedNote[] }).notes
        : [];

    return targets.map((t, i) => {
      const d = arr[i];
      if (d?.connectionNote && d?.firstMessage) {
        return {
          connectionNote: stripEmDashes(d.connectionNote).slice(0, 300),
          firstMessage: stripEmDashes(d.firstMessage),
        };
      }
      return fallbackDraft(t, client.fullName, client.currentRole);
    });
  } catch (err) {
    console.error("[linkedinTasks] draftNotes AI call failed, using fallback:", err);
    return targets.map((t) => fallbackDraft(t, client.fullName, client.currentRole));
  }
}

// ─── GET /today — checklist across all active clients ───────────────────────
router.get("/today", async (c) => {
  const csmId = c.req.query("csmId");
  const clients = await prisma.client.findMany({
    where: { status: "active", ...(csmId ? { assignedCsmId: csmId } : {}) },
  });
  const start = todayStart();

  const data = await Promise.all(
    clients.map(async (client) => {
      // All tasks created today (used for the limit) + any still-pending tasks
      // from earlier days so nothing gets stranded off the checklist.
      const [tasks, doneToday, createdToday] = await Promise.all([
        prisma.linkedinTask.findMany({
          where: {
            clientId: client.id,
            OR: [{ createdAt: { gte: start } }, { status: "pending" }],
          },
          orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        }),
        prisma.linkedinTask.count({
          where: { clientId: client.id, status: "done", doneAt: { gte: start } },
        }),
        prisma.linkedinTask.count({
          where: { clientId: client.id, createdAt: { gte: start } },
        }),
      ]);

      const pendingToday = tasks.filter((t) => t.status === "pending").length;

      return {
        clientId: client.id,
        clientName: client.fullName,
        clientRole: client.currentRole,
        limit: DAILY_CONNECT_LIMIT,
        doneToday,
        pendingToday,
        remaining: Math.max(0, DAILY_CONNECT_LIMIT - createdToday),
        tasks: tasks.map(serialize),
      };
    })
  );

  return c.json({ data });
});

// ─── GET / — list tasks (optionally filtered by client) ─────────────────────
router.get("/", async (c) => {
  const clientId = c.req.query("clientId");
  const status = c.req.query("status");
  const tasks = await prisma.linkedinTask.findMany({
    where: {
      ...(clientId ? { clientId } : {}),
      ...(status ? { status } : {}),
    },
    orderBy: { createdAt: "desc" },
  });
  return c.json({ data: tasks.map(serialize) });
});

// ─── POST /generate/:clientId — generate today's tasks ──────────────────────
router.post("/generate/:clientId", async (c) => {
  const clientId = c.req.param("clientId");
  const client = await prisma.client.findUnique({ where: { id: clientId } });
  if (!client) {
    return c.json({ error: { message: "Client not found", code: "NOT_FOUND" } }, 404);
  }

  if (generating.has(clientId)) {
    return c.json(
      {
        error: {
          message: "Already generating tasks for this client. Please wait a moment.",
          code: "ALREADY_GENERATING",
        },
      },
      409
    );
  }
  generating.add(clientId);
  try {
  const start = todayStart();
  const createdToday = await prisma.linkedinTask.count({
    where: { clientId, createdAt: { gte: start } },
  });
  const remaining = DAILY_CONNECT_LIMIT - createdToday;
  if (remaining <= 0) {
    return c.json({
      data: { created: [], message: `Daily limit of ${DAILY_CONNECT_LIMIT} reached.` },
    });
  }

  // Candidate decision-makers come from this client's recent, active job matches.
  const jobs = await prisma.jobMatch.findMany({
    where: {
      clientId,
      status: { in: ["new", "shortlisted", "applied", "followed_up"] },
      decisionMakers: { not: null },
    },
    orderBy: { matchScore: "desc" },
    take: 100,
  });

  // Existing tasks (any status) — dedupe so we never re-queue the same person.
  const existing = await prisma.linkedinTask.findMany({
    where: { clientId },
    select: { targetName: true, targetCompany: true, targetLinkedin: true },
  });
  const seen = new Set(existing.map((t) => targetKey(t.targetName, t.targetCompany, t.targetLinkedin)));

  interface Candidate extends DraftTarget {
    linkedin: string;
    jobMatchId: string;
  }
  const candidates: Candidate[] = [];
  for (const job of jobs) {
    if (candidates.length >= Math.min(remaining, MAX_DRAFT_BATCH)) break;
    for (const dm of parseDecisionMakers(job.decisionMakers)) {
      if (candidates.length >= Math.min(remaining, MAX_DRAFT_BATCH)) break;
      if (!dm.linkedin) continue; // LinkedIn-only contacts are the point of this feature
      const key = targetKey(dm.name, job.company, dm.linkedin);
      if (seen.has(key)) continue;
      seen.add(key);
      candidates.push({
        name: dm.name,
        title: dm.title ?? null,
        company: job.company,
        jobTitle: job.jobTitle,
        linkedin: dm.linkedin,
        jobMatchId: job.id,
      });
    }
  }

  if (candidates.length === 0) {
    return c.json({
      data: {
        created: [],
        message:
          "No new LinkedIn contacts found. Run a job scan / enrichment to surface more decision-makers with LinkedIn profiles.",
      },
    });
  }

  const targetRoles: string[] = client.targetRoles ? JSON.parse(client.targetRoles) : [];
  const drafts = await draftNotes(candidates, {
    fullName: client.fullName,
    currentRole: client.currentRole,
    currentCompany: client.currentCompany,
    targetRoles,
    seniorityBand: seniorityFromYears(client.yearsExperience),
  });

  const created = await Promise.all(
    candidates.map((cand, i) =>
      prisma.linkedinTask.create({
        data: {
          clientId,
          jobMatchId: cand.jobMatchId,
          type: "connect",
          targetName: cand.name,
          targetTitle: cand.title,
          targetCompany: cand.company,
          targetLinkedin: cand.linkedin,
          connectionNote: drafts[i]?.connectionNote ?? null,
          firstMessage: drafts[i]?.firstMessage ?? null,
          status: "pending",
        },
      })
    )
  );

  const user = c.get("user");
  if (user) {
    await prisma.activity.create({
      data: {
        clientId,
        csmId: user.id,
        type: "linkedin_task",
        title: `${created.length} LinkedIn tasks generated`,
        description: `Drafted connection notes for ${created.length} contact${created.length === 1 ? "" : "s"}.`,
      },
    });
  }

  return c.json({ data: { created: created.map(serialize) } });
  } finally {
    generating.delete(clientId);
  }
});

// ─── POST / — manual single task add ────────────────────────────────────────
router.post("/", zValidator("json", CreateLinkedinTaskSchema), async (c) => {
  const body = c.req.valid("json");
  const client = await prisma.client.findUnique({ where: { id: body.clientId } });
  if (!client) {
    return c.json({ error: { message: "Client not found", code: "NOT_FOUND" } }, 404);
  }
  const task = await prisma.linkedinTask.create({
    data: {
      clientId: body.clientId,
      jobMatchId: body.jobMatchId ?? null,
      type: body.type,
      targetName: body.targetName,
      targetTitle: body.targetTitle ?? null,
      targetCompany: body.targetCompany ?? null,
      targetLinkedin: body.targetLinkedin ?? null,
      connectionNote: body.connectionNote ? stripEmDashes(body.connectionNote).slice(0, 300) : null,
      firstMessage: body.firstMessage ? stripEmDashes(body.firstMessage) : null,
    },
  });
  return c.json({ data: serialize(task) });
});

// ─── PATCH /:id — update status / edit note ─────────────────────────────────
router.patch("/:id", zValidator("json", UpdateLinkedinTaskSchema), async (c) => {
  const id = c.req.param("id");
  const body = c.req.valid("json");
  const existing = await prisma.linkedinTask.findUnique({ where: { id } });
  if (!existing) {
    return c.json({ error: { message: "Task not found", code: "NOT_FOUND" } }, 404);
  }

  const data: Record<string, unknown> = {};
  if (body.status !== undefined) {
    data.status = body.status;
    data.doneAt = body.status === "done" ? new Date() : null;
  }
  if (body.connectionNote !== undefined)
    data.connectionNote = body.connectionNote ? stripEmDashes(body.connectionNote).slice(0, 300) : null;
  if (body.firstMessage !== undefined)
    data.firstMessage = body.firstMessage ? stripEmDashes(body.firstMessage) : null;
  if (body.notes !== undefined) data.notes = body.notes;

  const task = await prisma.linkedinTask.update({ where: { id }, data });
  return c.json({ data: serialize(task) });
});

// ─── DELETE /:id ────────────────────────────────────────────────────────────
router.delete("/:id", async (c) => {
  await prisma.linkedinTask.delete({ where: { id: c.req.param("id") } });
  return c.json({ data: { ok: true } });
});

export { router as linkedinTasksRouter };
