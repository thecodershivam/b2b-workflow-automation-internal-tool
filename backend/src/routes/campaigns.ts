import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { prisma } from "../prisma";
import { serialize } from "../lib/serialize";
import { type AppEnv } from "../lib/middleware";
import { CreateScheduledCampaignSchema } from "../types";
import { queuedEmailWhere } from "../lib/outreachSend";

const router = new Hono<AppEnv>();

// Attach a clientName by looking up the client (when clientId is set). Keeps the
// schema FK-free while still giving the frontend a label to show.
async function serializeCampaign(c: {
  clientId: string | null;
  [k: string]: unknown;
}): Promise<Record<string, unknown>> {
  let clientName: string | null = null;
  if (c.clientId) {
    const client = await prisma.client.findUnique({
      where: { id: c.clientId },
      select: { fullName: true },
    });
    clientName = client?.fullName ?? null;
  }
  return { ...serialize(c), clientName };
}

// ── static routes FIRST (before /:id params) ──

// How many queued emails this campaign would send. Powers the create dialog.
router.get("/preview", async (c) => {
  const scopeParam = c.req.query("scope");
  const scope = scopeParam === "client" ? "client" : "all";
  const clientId = c.req.query("clientId") ?? null;

  if (scope === "client" && !clientId) {
    return c.json(
      { error: { message: "clientId is required when scope is 'client'", code: "BAD_REQUEST" } },
      400
    );
  }

  const queuedCount = await prisma.outreach.count({ where: queuedEmailWhere(scope, clientId) });
  return c.json({ data: { queuedCount } });
});

// Create a scheduled campaign. Does NOT block on a current 0-queued count — the
// CSM may queue more emails before sendAt fires.
router.post("/", zValidator("json", CreateScheduledCampaignSchema), async (c) => {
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

  const queuedCount = await prisma.outreach.count({ where: queuedEmailWhere(scope, clientId) });

  const created = await prisma.scheduledCampaign.create({
    data: {
      name: input.name,
      scope,
      clientId,
      sendAt: new Date(input.sendAt),
      intervalSeconds: input.intervalSeconds,
      jitterSeconds: input.jitterSeconds,
      createdById: user.id,
    },
  });

  return c.json({ data: { ...(await serializeCampaign(created)), queuedCount } });
});

// List campaigns, newest first. Optional ?status= filter.
router.get("/", async (c) => {
  const status = c.req.query("status");
  const items = await prisma.scheduledCampaign.findMany({
    where: { ...(status ? { status } : {}) },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  // Batch-resolve client names in scope to avoid N+1 lookups.
  const clientIds = [...new Set(items.map((i) => i.clientId).filter((id): id is string => !!id))];
  const clients = clientIds.length
    ? await prisma.client.findMany({
        where: { id: { in: clientIds } },
        select: { id: true, fullName: true },
      })
    : [];
  const nameById = new Map(clients.map((cl) => [cl.id, cl.fullName]));

  return c.json({
    data: items.map((i) => ({
      ...serialize(i),
      clientName: i.clientId ? nameById.get(i.clientId) ?? null : null,
    })),
  });
});

router.get("/:id", async (c) => {
  const item = await prisma.scheduledCampaign.findUnique({ where: { id: c.req.param("id") } });
  if (!item) return c.json({ error: { message: "Not found", code: "NOT_FOUND" } }, 404);
  return c.json({ data: await serializeCampaign(item) });
});

// Cancel a pending or running campaign. For running ones, the scheduler loop
// observes status="cancelled" and stops after the in-flight email. Terminal
// campaigns are returned unchanged.
router.post("/:id/cancel", async (c) => {
  const id = c.req.param("id");
  const item = await prisma.scheduledCampaign.findUnique({ where: { id } });
  if (!item) return c.json({ error: { message: "Not found", code: "NOT_FOUND" } }, 404);

  if (item.status === "pending" || item.status === "running") {
    const updated = await prisma.scheduledCampaign.update({
      where: { id },
      data: { status: "cancelled", ...(item.status === "pending" ? { completedAt: new Date() } : {}) },
    });
    return c.json({ data: await serializeCampaign(updated) });
  }

  return c.json({ data: await serializeCampaign(item) });
});

router.delete("/:id", async (c) => {
  await prisma.scheduledCampaign.delete({ where: { id: c.req.param("id") } });
  return c.json({ data: { ok: true } });
});

export { router as campaignsRouter };
