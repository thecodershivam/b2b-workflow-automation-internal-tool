import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { prisma } from "../prisma";
import { serialize } from "../lib/serialize";
import { requireAuth, type AppEnv } from "../lib/middleware";
import { AI_PREMIUM_MODEL, chatCompletion, extractJson, isAiConfigured } from "../lib/openai";
import { CreateOutreachSchema, UpdateOutreachSchema, SendBatchSchema, ScanRepliesSchema } from "../types";
import { fetchRecentInbox } from "../lib/gmailInbox";
import { classifyReply } from "../lib/replyClassifier";
import { buildSlotsFromOutreach, categorizeDM, getTemplate, renderTemplate, seniorityFromYears } from "../lib/templates";
import {
  cancelScheduledFollowUps,
  generateAndScheduleFollowUps,
  markJobAsApplied,
  queuedEmailWhere,
  sendOutreachById,
} from "../lib/outreachSend";

const router = new Hono<AppEnv>();

// ── Throttled batch sender ───────────────────────────────────────────────────
// One-shot "send all queued" with a configurable gap (+ jitter) between each
// email so a client's Gmail doesn't get rate-flagged. Runs in-process and is
// tracked in memory; the frontend polls /send-batch/:batchId for progress.

interface BatchRun {
  batchId: string;
  scope: "all" | "client";
  clientId: string | null;
  intervalSeconds: number;
  jitterSeconds: number;
  status: "running" | "done" | "cancelled" | "failed";
  total: number;
  sent: number;
  failed: number;
  current: string | null;
  nextSendAt: string | null;
  errors: string[];
  startedAt: Date;
  completedAt?: Date;
  cancelRequested: boolean;
}

const sendBatches = new Map<string, BatchRun>();

async function runSendBatch(batch: BatchRun, csmId: string): Promise<void> {
  const items = await prisma.outreach.findMany({
    where: queuedEmailWhere(batch.scope, batch.clientId),
    include: { client: { select: { fullName: true } } },
    orderBy: [{ clientId: "asc" }, { createdAt: "asc" }],
  });
  batch.total = items.length;

  for (let i = 0; i < items.length; i++) {
    if (batch.cancelRequested) break;
    const item = items[i]!;
    batch.current = `${item.targetName} · ${item.targetCompany ?? "?"} (${item.client.fullName})`;
    batch.nextSendAt = null;

    const res = await sendOutreachById(item.id, csmId);
    if (res.ok) {
      batch.sent++;
    } else {
      batch.failed++;
      batch.errors.push(`${item.targetEmail}: ${res.message}`);
    }

    // Wait between sends (skip the wait after the last one).
    if (i < items.length - 1 && !batch.cancelRequested) {
      const jitter =
        batch.jitterSeconds > 0 ? Math.floor(Math.random() * (batch.jitterSeconds + 1)) : 0;
      const waitSec = batch.intervalSeconds + jitter;
      batch.nextSendAt = new Date(Date.now() + waitSec * 1000).toISOString();
      // Sleep in 1s chunks so a cancel takes effect quickly.
      for (let s = 0; s < waitSec; s++) {
        if (batch.cancelRequested) break;
        await new Promise((r) => setTimeout(r, 1000));
      }
    }
  }

  batch.current = null;
  batch.nextSendAt = null;
  batch.completedAt = new Date();
  if (batch.status === "running") {
    batch.status = batch.cancelRequested ? "cancelled" : "done";
  }
}

function serializeBatch(b: BatchRun) {
  return {
    ...b,
    startedAt: b.startedAt.toISOString(),
    completedAt: b.completedAt?.toISOString() ?? null,
  };
}

// ── static routes FIRST (before /:id params) ──

// Process scheduled follow-ups: move due items from "scheduled" → "queued"
router.post("/process-scheduled", async (c) => {
  const now = new Date();
  const due = await prisma.outreach.findMany({
    where: {
      status: "scheduled",
      scheduledFor: { lte: now },
    },
  });

  if (due.length === 0) {
    return c.json({ data: { processed: 0 } });
  }

  await prisma.outreach.updateMany({
    where: { id: { in: due.map((d) => d.id) } },
    data: { status: "queued" },
  });

  return c.json({ data: { processed: due.length } });
});

// Start a throttled "send all queued" batch. Returns immediately with a
// batchId; poll /send-batch/:batchId for live progress.
router.post("/send-batch", zValidator("json", SendBatchSchema), async (c) => {
  const input = c.req.valid("json");
  const user = c.get("user")!;
  const scope = input.scope;
  const clientId = scope === "client" ? input.clientId ?? null : null;

  if (scope === "client" && !clientId) {
    return c.json(
      { error: { message: "clientId is required when scope is 'client'", code: "BAD_REQUEST" } },
      400
    );
  }

  const total = await prisma.outreach.count({ where: queuedEmailWhere(scope, clientId) });
  if (total === 0) {
    return c.json(
      { error: { message: "No queued emails to send", code: "NOTHING_QUEUED" } },
      400
    );
  }

  const batchId = crypto.randomUUID();
  const batch: BatchRun = {
    batchId,
    scope,
    clientId,
    intervalSeconds: input.intervalSeconds,
    jitterSeconds: input.jitterSeconds,
    status: "running",
    total,
    sent: 0,
    failed: 0,
    current: null,
    nextSendAt: null,
    errors: [],
    startedAt: new Date(),
    cancelRequested: false,
  };
  sendBatches.set(batchId, batch);

  runSendBatch(batch, user.id).catch((err) => {
    console.error("[SendBatch] Fatal error:", err);
    batch.status = "failed";
    batch.errors.push(err instanceof Error ? err.message : String(err));
    batch.completedAt = new Date();
  });

  return c.json({ data: { batchId, total } });
});

// Poll batch status.
router.get("/send-batch/:batchId", (c) => {
  const batch = sendBatches.get(c.req.param("batchId"));
  if (!batch) {
    return c.json({ error: { message: "Batch not found", code: "NOT_FOUND" } }, 404);
  }
  return c.json({ data: serializeBatch(batch) });
});

// Request cancellation — the in-flight email finishes, then the batch stops.
router.post("/send-batch/:batchId/cancel", (c) => {
  const batch = sendBatches.get(c.req.param("batchId"));
  if (!batch) {
    return c.json({ error: { message: "Batch not found", code: "NOT_FOUND" } }, 404);
  }
  batch.cancelRequested = true;
  return c.json({ data: serializeBatch(batch) });
});

// ── Reply detection (Phase 2) ────────────────────────────────────────────────
// Manual "check for replies": scans connected Gmail inboxes over IMAP, matches
// inbound mail to sent outreach, AI-categorizes, and flags real replies (which
// also cancels their pending follow-ups). Tracked in memory; frontend polls.

interface ReplyScanRun {
  scanId: string;
  status: "running" | "done" | "failed";
  accountsTotal: number;
  accountsScanned: number;
  repliesFound: number;
  byCategory: Record<string, number>;
  current: string | null;
  errors: string[];
  startedAt: Date;
  completedAt?: Date;
}

const replyScans = new Map<string, ReplyScanRun>();

function serializeReplyScan(s: ReplyScanRun) {
  return {
    ...s,
    startedAt: s.startedAt.toISOString(),
    completedAt: s.completedAt?.toISOString() ?? null,
  };
}

const REPLY_SCAN_LOOKBACK_DAYS = 21;

async function runReplyScan(
  scan: ReplyScanRun,
  scope: "all" | "client",
  clientId: string | null,
  csmId: string,
): Promise<void> {
  const gmails = await prisma.clientGmail.findMany({
    where: {
      isDefault: true,
      verifiedAt: { not: null },
      ...(scope === "client" && clientId ? { clientId } : {}),
    },
    include: { client: { select: { fullName: true } } },
  });
  scan.accountsTotal = gmails.length;

  for (const gmail of gmails) {
    if (gmail.client) scan.current = gmail.client.fullName;
    const now = new Date();
    const lookbackFloor = new Date(now.getTime() - REPLY_SCAN_LOOKBACK_DAYS * 86400000);
    // Re-scan from a day before the last scan to catch anything near the boundary.
    const since = gmail.lastInboxScanAt
      ? new Date(Math.max(gmail.lastInboxScanAt.getTime() - 86400000, lookbackFloor.getTime()))
      : lookbackFloor;

    try {
      // Candidate sent outreaches for this client we haven't matched a reply to yet.
      const candidates = await prisma.outreach.findMany({
        where: {
          clientId: gmail.clientId,
          channel: "email",
          targetEmail: { not: null },
          sentAt: { not: null },
          replyMessageId: null,
        },
        orderBy: { sentAt: "desc" },
      });

      // Index by target email (lowercased) → outreaches newest-first.
      const byEmail = new Map<string, typeof candidates>();
      for (const o of candidates) {
        const key = (o.targetEmail ?? "").toLowerCase();
        if (!key) continue;
        const arr = byEmail.get(key) ?? [];
        arr.push(o);
        byEmail.set(key, arr);
      }

      const messages = await fetchRecentInbox(
        { email: gmail.email, appPassword: gmail.appPassword },
        since,
      );

      // Oldest-first so the earliest reply wins per outreach.
      messages.sort((a, b) => a.date.getTime() - b.date.getTime());

      const handledOutreachIds = new Set<string>();

      for (const msg of messages) {
        const arr = byEmail.get(msg.fromEmail);
        if (!arr || arr.length === 0) continue;
        // Most recent outreach sent at or before this message's arrival.
        const match = arr.find(
          (o) =>
            !handledOutreachIds.has(o.id) &&
            o.sentAt != null &&
            o.sentAt.getTime() <= msg.date.getTime() + 60000, // 1-min grace
        );
        if (!match) continue;

        const category = await classifyReply(msg.subject, msg.text);
        const snippet = msg.text.slice(0, 600);
        handledOutreachIds.add(match.id);
        scan.byCategory[category] = (scan.byCategory[category] ?? 0) + 1;

        if (category === "auto_reply") {
          // Record it but don't treat as a real reply — keep the cadence going.
          await prisma.outreach.update({
            where: { id: match.id },
            data: {
              replyCategory: category,
              replySnippet: snippet,
              replyMessageId: msg.messageId,
            },
          });
          continue;
        }

        // Real human reply.
        scan.repliesFound++;
        await prisma.outreach.update({
          where: { id: match.id },
          data: {
            status: "replied",
            repliedAt: msg.date,
            replyCategory: category,
            replySnippet: snippet,
            replyMessageId: msg.messageId,
            replyHandled: false,
          },
        });
        // Cancel pending follow-ups for the whole thread.
        const threadRoot = match.followUpOf ?? match.id;
        await cancelScheduledFollowUps(threadRoot);
        await prisma.activity.create({
          data: {
            clientId: match.clientId,
            csmId,
            type: "reply_received",
            title: `Reply from ${match.targetName} at ${match.targetCompany ?? "?"}`,
            description: `[${category}] ${snippet.slice(0, 140)}`,
          },
        });
      }

      await prisma.clientGmail.update({
        where: { id: gmail.id },
        data: { lastInboxScanAt: now },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[ReplyScan] ${gmail.email} failed:`, message);
      scan.errors.push(`${gmail.email}: ${message}`);
    }

    scan.accountsScanned++;
  }

  scan.current = null;
  scan.completedAt = new Date();
  if (scan.status === "running") scan.status = "done";
}

// Start an inbox reply scan. Returns a scanId; poll /scan-replies/:scanId.
router.post("/scan-replies", zValidator("json", ScanRepliesSchema), async (c) => {
  const input = c.req.valid("json");
  const user = c.get("user")!;
  const scope = input.scope;
  const clientId = scope === "client" ? input.clientId ?? null : null;

  if (scope === "client" && !clientId) {
    return c.json(
      { error: { message: "clientId is required when scope is 'client'", code: "BAD_REQUEST" } },
      400,
    );
  }

  const scanId = crypto.randomUUID();
  const scan: ReplyScanRun = {
    scanId,
    status: "running",
    accountsTotal: 0,
    accountsScanned: 0,
    repliesFound: 0,
    byCategory: {},
    current: null,
    errors: [],
    startedAt: new Date(),
  };
  replyScans.set(scanId, scan);

  runReplyScan(scan, scope, clientId, user.id).catch((err) => {
    console.error("[ReplyScan] Fatal error:", err);
    scan.status = "failed";
    scan.errors.push(err instanceof Error ? err.message : String(err));
    scan.completedAt = new Date();
  });

  return c.json({ data: { scanId } });
});

router.get("/scan-replies/:scanId", (c) => {
  const scan = replyScans.get(c.req.param("scanId"));
  if (!scan) {
    return c.json({ error: { message: "Scan not found", code: "NOT_FOUND" } }, 404);
  }
  return c.json({ data: serializeReplyScan(scan) });
});

// List detected replies (for the Replies inbox). Defaults to unhandled only.
router.get("/replies", async (c) => {
  const includeHandled = c.req.query("includeHandled") === "true";
  const category = c.req.query("category");
  const replies = await prisma.outreach.findMany({
    where: {
      status: "replied",
      ...(includeHandled ? {} : { replyHandled: false }),
      ...(category ? { replyCategory: category } : {}),
    },
    include: {
      client: { select: { id: true, fullName: true } },
      jobMatch: { select: { id: true, jobTitle: true, company: true } },
    },
    orderBy: { repliedAt: "desc" },
    take: 300,
  });
  return c.json({ data: replies.map((r) => serialize(r)) });
});

// Lightweight count of unhandled replies (powers the sidebar badge).
router.get("/replies/count", async (c) => {
  const count = await prisma.outreach.count({
    where: { status: "replied", replyHandled: false },
  });
  return c.json({ data: { count } });
});

// Daily queue summary per CSM
router.get("/queue/today", async (c) => {
  const user = c.get("user")!;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const [queued, sentToday, repliedToday, scheduledToday] = await Promise.all([
    prisma.outreach.findMany({
      where: {
        status: "queued",
        followUpNumber: 0,
        client: { assignedCsmId: user.id },
      },
      include: {
        client: { select: { id: true, fullName: true } },
        jobMatch: { select: { jobTitle: true, company: true } },
      },
      orderBy: { createdAt: "asc" },
      take: 200,
    }),
    prisma.outreach.count({
      where: {
        status: "sent",
        sentAt: { gte: today, lt: tomorrow },
        client: { assignedCsmId: user.id },
      },
    }),
    prisma.outreach.count({
      where: {
        status: "replied",
        repliedAt: { gte: today, lt: tomorrow },
        client: { assignedCsmId: user.id },
      },
    }),
    prisma.outreach.count({
      where: {
        scheduledFor: { gte: today, lt: tomorrow },
        client: { assignedCsmId: user.id },
      },
    }),
  ]);

  return c.json({
    data: {
      queued: queued.map((q) => serialize(q)),
      sentToday,
      repliedToday,
      scheduledToday,
    },
  });
});

// Per-status outreach counts for a client
router.get("/counts", async (c) => {
  const clientId = c.req.query("clientId");
  if (!clientId) {
    return c.json(
      { error: { message: "clientId is required", code: "BAD_REQUEST" } },
      400
    );
  }

  const [counts, queuedOriginals] = await Promise.all([
    prisma.outreach.groupBy({
      by: ["status"],
      where: { clientId },
      _count: true,
    }),
    // Queued count should only reflect original outreach (not auto follow-ups),
    // matching what the list endpoint returns.
    prisma.outreach.count({
      where: { clientId, status: "queued", followUpNumber: 0 },
    }),
  ]);

  const result: Record<string, number> = {
    queued: 0,
    scheduled: 0,
    sent: 0,
    replied: 0,
    bounced: 0,
  };
  let total = 0;
  for (const row of counts) {
    result[row.status] = row._count;
    total += row._count;
  }
  // Override the queued count with the follow-up-excluded number.
  const queuedAll = result.queued ?? 0;
  result.queued = queuedOriginals;
  // Adjust total to exclude hidden follow-ups from the headline number.
  total -= (queuedAll - queuedOriginals);

  return c.json({ data: { ...result, total } });
});

// ── list & CRUD ──

router.get("/", async (c) => {
  const clientId = c.req.query("clientId");
  const status = c.req.query("status");
  const channel = c.req.query("channel");
  const mine = c.req.query("mine") === "true";
  const user = c.get("user")!;

  const items = await prisma.outreach.findMany({
    where: {
      ...(clientId ? { clientId } : {}),
      ...(status ? { status } : {}),
      ...(channel ? { channel } : {}),
      ...(mine ? { client: { assignedCsmId: user.id } } : {}),
      // Hide auto-generated follow-ups from the "queued" view — they're sent
      // automatically by the batch sender / campaign scheduler, not manually.
      ...(status === "queued" ? { followUpNumber: 0 } : {}),
    },
    include: {
      client: { select: { id: true, fullName: true, assignedCsmId: true } },
      jobMatch: { select: { id: true, jobTitle: true, company: true } },
    },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 500,
  });
  return c.json({ data: items.map((i) => serialize(i)) });
});

router.get("/:id", async (c) => {
  const item = await prisma.outreach.findUnique({
    where: { id: c.req.param("id") },
    include: {
      client: { select: { id: true, fullName: true } },
      jobMatch: true,
    },
  });
  if (!item) return c.json({ error: { message: "Not found", code: "NOT_FOUND" } }, 404);
  return c.json({ data: serialize(item) });
});

router.post("/", zValidator("json", CreateOutreachSchema), async (c) => {
  const data = c.req.valid("json");
  const created = await prisma.outreach.create({ data });
  return c.json({ data: serialize(created) });
});

router.patch("/:id", zValidator("json", UpdateOutreachSchema), async (c) => {
  const id = c.req.param("id");
  const body = c.req.valid("json");
  const updated = await prisma.outreach.update({
    where: { id },
    data: {
      ...body,
      ...(body.sentAt ? { sentAt: new Date(body.sentAt) } : {}),
      ...(body.repliedAt ? { repliedAt: new Date(body.repliedAt) } : {}),
    },
    include: {
      client: { select: { id: true, fullName: true } },
    },
  });

  if (body.status === "sent" || body.status === "replied") {
    if (body.status === "sent") {
      await markJobAsApplied(updated.jobMatchId);
    }
    await prisma.activity.create({
      data: {
        clientId: updated.clientId,
        csmId: c.get("user")!.id,
        type: body.status === "replied" ? "reply_received" : "outreach_sent",
        title:
          body.status === "replied"
            ? `Reply from ${updated.targetName} at ${updated.targetCompany ?? "?"}`
            : `Sent ${updated.channel} to ${updated.targetName} at ${updated.targetCompany ?? "?"}`,
      },
    });
  }

  if (body.status === "replied") {
    const threadRoot = updated.followUpOf ?? updated.id;
    cancelScheduledFollowUps(threadRoot);
  }

  return c.json({ data: serialize(updated) });
});

router.delete("/:id", async (c) => {
  await prisma.outreach.delete({ where: { id: c.req.param("id") } });
  return c.json({ data: { ok: true } });
});

// Get the attachment for an outreach (base64). Kept out of list responses to
// keep payloads small — fetched on demand when re-opening the edit modal.
router.get("/:id/attachment", async (c) => {
  const id = c.req.param("id");
  const o = await prisma.outreach.findUnique({
    where: { id },
    select: { attachmentName: true, attachmentData: true },
  });
  if (!o) {
    return c.json({ error: { message: "Outreach not found", code: "NOT_FOUND" } }, 404);
  }
  return c.json({
    data: {
      attachmentName: o.attachmentName,
      attachmentData: o.attachmentData,
    },
  });
});

// Mark sent + auto-schedule follow-ups
router.post("/:id/mark-sent", async (c) => {
  const id = c.req.param("id");
  const updated = await prisma.outreach.update({
    where: { id },
    data: { status: "sent", sentAt: new Date() },
  });
  await markJobAsApplied(updated.jobMatchId);
  await prisma.activity.create({
    data: {
      clientId: updated.clientId,
      csmId: c.get("user")!.id,
      type: "outreach_sent",
      title: `Sent ${updated.channel} to ${updated.targetName}`,
    },
  });

  generateAndScheduleFollowUps(id, c.get("user")!.id);

  return c.json({ data: serialize(updated) });
});

// Send email via client's Gmail SMTP (with attachment support)
router.post("/:id/send", async (c) => {
  const id = c.req.param("id");
  const res = await sendOutreachById(id, c.get("user")!.id);
  if (!res.ok) {
    const status = res.code === "NOT_FOUND" ? 404 : res.code === "SEND_FAILED" ? 500 : 400;
    return c.json({ error: { message: res.message, code: res.code } }, status);
  }
  const updated = await prisma.outreach.findUnique({ where: { id } });
  return c.json({ data: serialize(updated) });
});

// Generate follow-up message via AI (manual)
router.post(
  "/:id/follow-up",
  zValidator("json", z.object({ followUpNumber: z.number().min(1).max(3) })),
  async (c) => {
    if (!isAiConfigured()) {
      return c.json(
        {
          error: {
            message: "ANTHROPIC_API_KEY not set. Add it via ENV tab to enable AI features.",
            code: "MISSING_KEY",
          },
        },
        400
      );
    }

    const id = c.req.param("id");
    const { followUpNumber } = c.req.valid("json");
    const original = await prisma.outreach.findUnique({
      where: { id },
      include: { client: true, jobMatch: true },
    });
    if (!original) return c.json({ error: { message: "Not found", code: "NOT_FOUND" } }, 404);

    const text = await chatCompletion({
      model: AI_PREMIUM_MODEL,
      maxTokens: 1200,
      system:
        "You write brief, professional follow-up emails for Indian job seekers. Return ONLY valid JSON.",
      prompt: `Write follow-up #${followUpNumber} from ${original.client.fullName} to ${original.targetName} (${original.targetTitle ?? ""}, ${original.targetCompany ?? ""}).

Original email subject: ${original.subject ?? ""}
Original body: ${original.message}

Tone: Polite, value-adding, NOT pushy. Reference original email briefly. ${followUpNumber === 1 ? "Add one new value point or insight." : "Be very short, final nudge."}

Return JSON: { "subject": string, "body": string }`,
    });
    const parsed = extractJson<{ subject: string; body: string }>(text);

    const created = await prisma.outreach.create({
      data: {
        clientId: original.clientId,
        jobMatchId: original.jobMatchId,
        channel: original.channel,
        targetName: original.targetName,
        targetTitle: original.targetTitle,
        targetCompany: original.targetCompany,
        targetEmail: original.targetEmail,
        targetLinkedin: original.targetLinkedin,
        subject: parsed.subject,
        message: parsed.body,
        status: "queued",
        followUpOf: original.id,
        followUpNumber,
      },
    });
    return c.json({ data: serialize(created) });
  }
);

// Apply a template to an existing outreach. ZERO AI cost — used by the
// "Pick template" dropdown in the outreach editor. Either pass a templateId,
// or let the server pick based on (kind, dmCategory) where dmCategory is
// auto-classified from outreach.targetTitle.
router.post(
  "/:id/apply-template",
  zValidator(
    "json",
    z.object({
      templateId: z.string().optional(),
      kind: z.enum(["followup1", "followup2", "dm_variant", "initial"]).optional(),
    })
  ),
  async (c) => {
    const id = c.req.param("id");
    const { templateId, kind } = c.req.valid("json");

    const outreach = await prisma.outreach.findUnique({
      where: { id },
      include: { client: true, jobMatch: true },
    });
    if (!outreach) {
      return c.json({ error: { message: "Outreach not found", code: "NOT_FOUND" } }, 404);
    }

    const dmCategory = categorizeDM(outreach.targetTitle);

    let template: { subjectTemplate: string; bodyTemplate: string } | null = null;
    if (templateId) {
      const explicit = await prisma.emailTemplate.findUnique({ where: { id: templateId } });
      if (!explicit) {
        return c.json({ error: { message: "Template not found", code: "TEMPLATE_NOT_FOUND" } }, 404);
      }
      template = { subjectTemplate: explicit.subjectTemplate, bodyTemplate: explicit.bodyTemplate };
    } else {
      const resolvedKind =
        kind ??
        (outreach.followUpNumber === 1
          ? "followup1"
          : outreach.followUpNumber === 2
            ? "followup2"
            : "dm_variant");
      template = await getTemplate({
        kind: resolvedKind,
        dmCategory,
        clientId: outreach.clientId,
        seniorityBand: seniorityFromYears(outreach.client.yearsExperience),
      });
    }

    if (!template) {
      return c.json(
        { error: { message: `No template available for category=${dmCategory}`, code: "NO_TEMPLATE" } },
        404
      );
    }

    const slots = buildSlotsFromOutreach(outreach);
    const updated = await prisma.outreach.update({
      where: { id },
      data: {
        subject: renderTemplate(template.subjectTemplate, slots),
        message: renderTemplate(template.bodyTemplate, slots),
      },
    });

    return c.json({
      data: serialize(updated),
      meta: { dmCategory, source: "template" },
    });
  }
);

// Get follow-ups for a specific outreach thread
router.get("/:id/follow-ups", async (c) => {
  const id = c.req.param("id");
  const followUps = await prisma.outreach.findMany({
    where: { followUpOf: id },
    orderBy: { followUpNumber: "asc" },
    select: {
      id: true,
      followUpNumber: true,
      status: true,
      scheduledFor: true,
      sentAt: true,
      subject: true,
    },
  });
  return c.json({ data: followUps.map((f) => serialize(f)) });
});

export { router as outreachRouter };
