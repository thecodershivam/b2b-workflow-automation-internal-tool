import { Hono } from "hono";
import { prisma } from "../prisma";
import { type AppEnv } from "../lib/middleware";
import { TeamMetricsRangeSchema } from "../types";

const router = new Hono<AppEnv>();

function todayStart(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

// Known action keys surfaced in the metrics dashboard. `total` is computed by
// summing ALL activity types for a CSM (not just these), so it stays honest if
// new Activity types appear later without a code change.
const ACTION_KEYS = [
  "outreach_sent",
  "job_added",
  "jobs_found",
  "cv_generated",
  "linkedin_audit",
  "dm_enriched",
  "linkedin_task",
  "cadence_applied",
  "client_created",
  "weekly_report",
  "reply_received",
] as const;

// ─── GET /metrics?range=today|7d|30d — per-employee activity aggregation ─────
router.get("/metrics", async (c) => {
  const parsed = TeamMetricsRangeSchema.safeParse(c.req.query("range") ?? "7d");
  const range = parsed.success ? parsed.data : "7d";

  const now = new Date();
  let from: Date;
  if (range === "today") {
    from = todayStart();
  } else if (range === "30d") {
    from = new Date(now.getTime() - 30 * 86_400_000);
  } else {
    from = new Date(now.getTime() - 7 * 86_400_000);
  }

  const [grouped, users] = await Promise.all([
    prisma.activity.groupBy({
      by: ["csmId", "type"],
      where: { createdAt: { gte: from }, csmId: { not: null } },
      _count: { _all: true },
    }),
    prisma.user.findMany({
      include: { _count: { select: { assignedClients: true } } },
      orderBy: { name: "asc" },
    }),
  ]);

  // Pivot: csmId -> { [type]: count }
  const byCsm = new Map<string, Record<string, number>>();
  for (const row of grouped) {
    if (!row.csmId) continue;
    const m = byCsm.get(row.csmId) ?? {};
    m[row.type] = (m[row.type] ?? 0) + row._count._all;
    byCsm.set(row.csmId, m);
  }

  const totals: Record<string, number> = {};
  for (const k of ACTION_KEYS) totals[k] = 0;
  totals.total = 0;

  const employees = users.map((u) => {
    const counts = byCsm.get(u.id) ?? {};

    const actions: Record<string, number> = {};
    for (const k of ACTION_KEYS) actions[k] = counts[k] ?? 0;

    // Honest total: sum across ALL types present for this CSM.
    let total = 0;
    for (const v of Object.values(counts)) total += v;
    actions.total = total;

    for (const k of ACTION_KEYS) totals[k] = (totals[k] ?? 0) + (actions[k] ?? 0);
    totals.total = (totals.total ?? 0) + total;

    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      assignedClients: u._count.assignedClients,
      actions,
    };
  });

  employees.sort((a, b) => (b.actions.total ?? 0) - (a.actions.total ?? 0));
  totals.employees = users.length;

  return c.json({
    data: {
      range,
      from: from.toISOString(),
      to: now.toISOString(),
      employees,
      totals,
    },
  });
});

export { router as teamRouter };
