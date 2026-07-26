import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { prisma } from "../prisma";
import { serialize } from "../lib/serialize";
import { type AppEnv } from "../lib/middleware";
import { GenerateWeeklyReportSchema } from "../types";
import { generateWeeklyReport, weekRangeFor } from "../lib/weeklyReports";

const router = new Hono<AppEnv>();

// GET /?clientId= — a client's reports, newest week first.
router.get("/", async (c) => {
  const clientId = c.req.query("clientId");
  if (!clientId) {
    return c.json({ error: { message: "clientId required", code: "BAD_REQUEST" } }, 400);
  }
  const reports = await prisma.weeklyReport.findMany({
    where: { clientId },
    orderBy: { weekStart: "desc" },
    take: 52,
  });
  return c.json({ data: reports.map(serialize) });
});

// POST /generate — one client. Defaults to the last completed week.
router.post("/generate", zValidator("json", GenerateWeeklyReportSchema), async (c) => {
  const { clientId, weekStart: weekStartStr } = c.req.valid("json");
  const { weekStart, weekEnd } = weekStartStr
    ? weekRangeForExplicit(new Date(weekStartStr))
    : weekRangeFor(new Date(), "last");

  try {
    const report = await generateWeeklyReport(
      clientId,
      weekStart,
      weekEnd,
      c.get("user")?.id ?? null
    );
    return c.json({ data: serialize(report) });
  } catch (err) {
    if ((err as Error).message === "Client not found") {
      return c.json({ error: { message: "Client not found", code: "NOT_FOUND" } }, 404);
    }
    console.error("[weeklyReports/generate] failed:", err);
    return c.json(
      { error: { message: `Generation failed: ${(err as Error).message}`, code: "GEN_ERROR" } },
      502
    );
  }
});

// POST /generate-all — last completed week for every active client.
router.post("/generate-all", async (c) => {
  const csmId = c.get("user")?.id ?? null;
  const { weekStart, weekEnd } = weekRangeFor(new Date(), "last");
  const clients = await prisma.client.findMany({
    where: { status: "active" },
    select: { id: true },
  });

  let generated = 0;
  const errors: string[] = [];
  for (const client of clients) {
    try {
      await generateWeeklyReport(client.id, weekStart, weekEnd, csmId);
      generated++;
    } catch (err) {
      errors.push(`${client.id}: ${(err as Error).message}`);
    }
  }

  return c.json({
    data: { generated, skipped: clients.length - generated, total: clients.length, errors },
  });
});

router.delete("/:id", async (c) => {
  await prisma.weeklyReport.delete({ where: { id: c.req.param("id") } });
  return c.json({ data: { ok: true } });
});

// Build a Mon-Sun window from an explicit Monday-ish date (snap to that week).
function weekRangeForExplicit(d: Date) {
  return weekRangeFor(d, "current");
}

export { router as weeklyReportsRouter };
