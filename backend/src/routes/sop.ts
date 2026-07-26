import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { prisma } from "../prisma";
import { serialize } from "../lib/serialize";
import { type AppEnv } from "../lib/middleware";
import {
  CreateSopItemSchema,
  UpdateSopItemSchema,
  SopCheckActionSchema,
} from "../types";

const router = new Hono<AppEnv>();

// Local "YYYY-MM-DD" day key (server-local, NOT UTC) — the daily reset boundary.
function dayKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// The global mount is requireAuth; admin-only endpoints enforce role in-handler.
function isAdmin(c: { get: (k: "user") => AppEnv["Variables"]["user"] }): boolean {
  return c.get("user")?.role === "admin";
}

// ─── GET /today — current user's checklist for today ─────────────────────────
router.get("/today", async (c) => {
  const me = c.get("user")!;
  const queryUserId = c.req.query("userId");
  const userId = me.role === "admin" && queryUserId ? queryUserId : me.id;
  const day = dayKey();

  const [items, checks] = await Promise.all([
    prisma.sopItem.findMany({ where: { active: true }, orderBy: { order: "asc" } }),
    prisma.sopCheck.findMany({ where: { userId, day } }),
  ]);

  const checkByItem = new Map(checks.map((ch) => [ch.sopItemId, ch]));

  const outItems = items.map((it) => {
    const ch = checkByItem.get(it.id);
    return {
      id: it.id,
      title: it.title,
      description: it.description,
      order: it.order,
      status: (ch ? ch.status : "pending") as "pending" | "done" | "skipped",
      doneAt: ch?.doneAt ? ch.doneAt.toISOString() : null,
    };
  });

  const total = outItems.length;
  const doneCount = outItems.filter((i) => i.status === "done").length;
  const pct = total ? Math.round((doneCount / total) * 100) : 0;

  return c.json({ data: { day, userId, total, doneCount, pct, items: outItems } });
});

// ─── PUT /check — toggle the CURRENT user's check for one item, today ────────
// Always operates on the current user (any userId in scope is ignored — users
// only toggle their own copy).
router.put("/check", zValidator("json", SopCheckActionSchema), async (c) => {
  const me = c.get("user")!;
  const { sopItemId, status } = c.req.valid("json");
  const day = dayKey();

  if (status === "pending") {
    await prisma.sopCheck.deleteMany({ where: { userId: me.id, sopItemId, day } });
    return c.json({ data: { ok: true } });
  }

  const doneAt = status === "done" ? new Date() : null;
  const check = await prisma.sopCheck.upsert({
    where: { userId_sopItemId_day: { userId: me.id, sopItemId, day } },
    update: { status, doneAt },
    create: { userId: me.id, sopItemId, day, status, doneAt },
  });

  return c.json({ data: serialize(check) });
});

// ─── Admin: list all items (incl. inactive) ──────────────────────────────────
router.get("/items", async (c) => {
  if (!isAdmin(c)) {
    return c.json({ error: { message: "Forbidden", code: "FORBIDDEN" } }, 403);
  }
  const items = await prisma.sopItem.findMany({ orderBy: { order: "asc" } });
  return c.json({ data: items.map(serialize) });
});

// ─── Admin: create a custom item ──────────────────────────────────────────────
router.post("/items", zValidator("json", CreateSopItemSchema), async (c) => {
  if (!isAdmin(c)) {
    return c.json({ error: { message: "Forbidden", code: "FORBIDDEN" } }, 403);
  }
  const body = c.req.valid("json");

  let order = body.order;
  if (order === undefined) {
    const last = await prisma.sopItem.findFirst({ orderBy: { order: "desc" } });
    order = (last?.order ?? 0) + 1;
  }

  const item = await prisma.sopItem.create({
    data: {
      title: body.title,
      description: body.description ?? null,
      order,
      isBuiltIn: false,
      active: true,
    },
  });
  return c.json({ data: serialize(item) });
});

// ─── Admin: update an item ────────────────────────────────────────────────────
router.patch("/items/:id", zValidator("json", UpdateSopItemSchema), async (c) => {
  if (!isAdmin(c)) {
    return c.json({ error: { message: "Forbidden", code: "FORBIDDEN" } }, 403);
  }
  const id = c.req.param("id");
  const body = c.req.valid("json");
  const existing = await prisma.sopItem.findUnique({ where: { id } });
  if (!existing) {
    return c.json({ error: { message: "Item not found", code: "NOT_FOUND" } }, 404);
  }

  const data: Record<string, unknown> = {};
  if (body.title !== undefined) data.title = body.title;
  if (body.description !== undefined) data.description = body.description;
  if (body.order !== undefined) data.order = body.order;
  if (body.active !== undefined) data.active = body.active;

  const item = await prisma.sopItem.update({ where: { id }, data });
  return c.json({ data: serialize(item) });
});

// ─── Admin: delete (soft-delete built-ins, hard-delete custom) ────────────────
router.delete("/items/:id", async (c) => {
  if (!isAdmin(c)) {
    return c.json({ error: { message: "Forbidden", code: "FORBIDDEN" } }, 403);
  }
  const id = c.req.param("id");
  const existing = await prisma.sopItem.findUnique({ where: { id } });
  if (!existing) {
    return c.json({ error: { message: "Item not found", code: "NOT_FOUND" } }, 404);
  }

  if (existing.isBuiltIn) {
    await prisma.sopItem.update({ where: { id }, data: { active: false } });
  } else {
    await prisma.sopItem.delete({ where: { id } });
  }
  return c.json({ data: { ok: true } });
});

export { router as sopRouter };
