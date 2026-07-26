import "@vibecodeapp/proxy"; // DO NOT REMOVE OTHERWISE VIBECODE PROXY WILL NOT WORK
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import "./env";
import { auth } from "./auth";
import { requireAuth, requireAdmin } from "./lib/middleware";
import { prisma } from "./prisma";
import { clientsRouter } from "./routes/clients";
import { usersRouter } from "./routes/users";
import { cvRouter } from "./routes/cv";
import { jobsRouter } from "./routes/jobs";
import { outreachRouter } from "./routes/outreach";
import { linkedinRouter } from "./routes/linkedin";
import { linkedinTasksRouter } from "./routes/linkedinTasks";
import { reportsRouter } from "./routes/reports";
import { weeklyReportsRouter } from "./routes/weeklyReports";
import { publicRouter } from "./routes/public";
import { jobScanRouter } from "./routes/jobScan";
import { enrichRouter } from "./routes/enrich";
import { locationsRouter } from "./routes/locations";
import { gmailRouter } from "./routes/gmail";
import { templatesRouter } from "./routes/templates";
import { cadencesRouter } from "./routes/cadences";
import { jobSearchStudioRouter } from "./routes/jobSearchStudio";
import { csvJobsRouter } from "./routes/csvJobs";
import { dailyOpsRouter } from "./routes/dailyOps";
import { campaignsRouter } from "./routes/campaigns";
import { teamRouter } from "./routes/team";
import { sopRouter } from "./routes/sop";
import { seedBuiltInTemplates } from "./lib/templates";
import { seedBuiltInCadences } from "./lib/cadences";
import { seedBuiltInSopItems } from "./lib/sopChecklist";
import { campaignTick } from "./lib/campaignScheduler";

const app = new Hono<{
  Variables: {
    user: typeof auth.$Infer.Session.user | null;
    session: typeof auth.$Infer.Session.session | null;
  };
}>();

const allowed = [
  /^http:\/\/localhost(:\d+)?$/,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/,
  /^https:\/\/[a-z0-9-]+\.dev\.vibecode\.run$/,
  /^https:\/\/[a-z0-9-]+\.vibecode\.run$/,
  /^https:\/\/[a-z0-9-]+\.vibecodeapp\.com$/,
  /^https:\/\/[a-z0-9-]+\.vibecode\.dev$/,
  /^https:\/\/vibecode\.dev$/,
];

app.use(
  "*",
  cors({
    origin: (origin) => (origin && allowed.some((re) => re.test(origin)) ? origin : null),
    credentials: true,
  })
);

app.use("*", logger());

// Auth middleware - populates user/session
app.use("*", async (c, next) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) {
    c.set("user", null);
    c.set("session", null);
    await next();
    return;
  }
  c.set("user", session.user);
  c.set("session", session.session);
  await next();
});

app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));

app.get("/health", (c) => c.json({ status: "ok" }));



app.get("/api/me", (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: { message: "Unauthorized", code: "UNAUTHORIZED" } }, 401);
  return c.json({ data: { user } });
});

// Auth-gated routes
app.use("/api/users/*", requireAuth);
app.use("/api/clients/*", requireAuth);
app.use("/api/cv/*", requireAuth);
app.use("/api/jobs/*", requireAuth);
app.use("/api/jobs/scan*", requireAuth);
app.use("/api/jobs/scans*", requireAuth);
app.use("/api/outreach/*", requireAuth);
app.use("/api/linkedin/*", requireAuth);
app.use("/api/linkedin-tasks/*", requireAuth);
app.use("/api/reports/*", requireAuth);
app.use("/api/weekly-reports/*", requireAuth);
app.use("/api/enrich/*", requireAuth);
app.use("/api/locations/*", requireAuth);
app.use("/api/gmail/*", requireAuth);
app.use("/api/templates/*", requireAuth);
app.use("/api/cadences/*", requireAuth);
app.use("/api/jobs/studio/*", requireAuth);
app.use("/api/csv-jobs/*", requireAuth);
app.use("/api/daily-ops/*", requireAuth);
app.use("/api/campaigns/*", requireAuth);
app.use("/api/team/*", requireAdmin);
app.use("/api/sop/*", requireAuth);

app.route("/api/users", usersRouter);
app.route("/api/clients", clientsRouter);
app.route("/api/cv", cvRouter);
app.route("/api/jobs", jobScanRouter);
app.route("/api/jobs", jobsRouter);
app.route("/api/outreach", outreachRouter);
app.route("/api/linkedin", linkedinRouter);
app.route("/api/linkedin-tasks", linkedinTasksRouter);
app.route("/api/reports", reportsRouter);
app.route("/api/weekly-reports", weeklyReportsRouter);
app.route("/api/enrich", enrichRouter);
app.route("/api/locations", locationsRouter);
app.route("/api/gmail", gmailRouter);
app.route("/api/templates", templatesRouter);
app.route("/api/cadences", cadencesRouter);
app.route("/api/jobs/studio", jobSearchStudioRouter);
app.route("/api/csv-jobs", csvJobsRouter);
app.route("/api/daily-ops", dailyOpsRouter);
app.route("/api/campaigns", campaignsRouter);
app.route("/api/team", teamRouter);
app.route("/api/sop", sopRouter);
app.route("/api/public", publicRouter);

const port = Number(process.env.PORT) || 3000;

console.log(`[Config] NODE_ENV: ${process.env.NODE_ENV ?? "not set (defaults to dev proxy)"}`);
console.log(`[Config] ANTHROPIC_API_KEY: ${process.env.ANTHROPIC_API_KEY ? "configured" : "MISSING"} (drives all AI: Opus for premium output, Sonnet for reasoning, Haiku for parsing)`);
console.log(`[Config] SERPER_API_KEY: ${process.env.SERPER_API_KEY ? "configured" : "MISSING"}`);
console.log(`[Config] GROWTHTOOLKIT_API_KEY: ${process.env.GROWTHTOOLKIT_API_KEY ? "configured" : "MISSING"}`);
console.log(`[Config] APIFY_API_KEY: ${process.env.APIFY_API_KEY ? "configured" : "MISSING"} (job board scraping + LinkedIn profiles & email finder)`);
console.log(`[Config] RAPIDAPI_KEY: ${process.env.RAPIDAPI_KEY ? "configured" : "not set"} (RapidAPI JSearch job aggregator)`);
console.log(`[Config] SCRAPER_API_KEY: ${process.env.SCRAPER_API_KEY ? "configured" : "not set"} (legacy, no longer required)`);
console.log(`[Config] DATABASE_URL: ${process.env.DATABASE_URL ? "configured" : "MISSING"}`);

// Seed built-in email templates on startup (idempotent). Don't block boot if
// the DB isn't reachable yet — the templates lookup at request time will just
// fall back to null and the caller already handles that path.
seedBuiltInTemplates()
  .then(() => console.log("[Templates] Built-in email templates seeded"))
  .catch((err) => console.error("[Templates] Failed to seed built-in templates:", err));

seedBuiltInCadences()
  .then(() => console.log("[Cadences] Built-in cadences seeded"))
  .catch((err) => console.error("[Cadences] Failed to seed built-in cadences:", err));

seedBuiltInSopItems()
  .then(() => console.log("[Sop] Built-in SOP items seeded"))
  .catch((err) => console.error("[Sop] Failed to seed built-in SOP items:", err));

// ─── Weekly report scheduler (Phase 5) ──────────────────────────────────────
// No external cron. The long-running Bun process checks once an hour; on Monday
// it generates last week's report for every active client. The
// (clientId, weekStart) unique + upsert makes repeated runs (and restarts)
// harmless, and a per-date marker stops it re-running within the same Monday.
let lastWeeklyRunDate: string | null = null;
async function maybeRunWeeklyReports(): Promise<void> {
  const now = new Date();
  if (now.getDay() !== 1) return; // 1 = Monday
  const dateKey = now.toISOString().slice(0, 10);
  if (lastWeeklyRunDate === dateKey) return;
  lastWeeklyRunDate = dateKey;

  try {
    const { generateWeeklyReport, weekRangeFor } = await import("./lib/weeklyReports");
    const { weekStart, weekEnd } = weekRangeFor(now, "last");
    const clients = await prisma.client.findMany({
      where: { status: "active" },
      select: { id: true },
    });
    console.log(`[WeeklyReports] Monday auto-run: generating for ${clients.length} active clients`);
    let ok = 0;
    for (const client of clients) {
      try {
        await generateWeeklyReport(client.id, weekStart, weekEnd, null);
        ok++;
      } catch (err) {
        console.error(`[WeeklyReports] auto-run failed for ${client.id}:`, err);
      }
    }
    console.log(`[WeeklyReports] Monday auto-run complete: ${ok}/${clients.length} generated`);
  } catch (err) {
    console.error("[WeeklyReports] scheduler error:", err);
  }
}
// Stagger the first check 1 min after boot, then hourly.
setTimeout(() => {
  void maybeRunWeeklyReports();
  setInterval(() => void maybeRunWeeklyReports(), 60 * 60 * 1000);
}, 60 * 1000);

// ─── Campaign scheduler (Phase 6) ───────────────────────────────────────────
// No external cron. Every 60s the long-running Bun process (a) promotes due
// "scheduled" follow-ups to "queued" and (b) launches any ScheduledCampaign
// whose sendAt has passed, sending its queued emails through the same throttled
// path as the manual "send all queued" batch. campaignTick() guards against
// overlapping runs internally, so a long-running campaign safely spans ticks.
// Stagger the first run ~45s after boot to avoid colliding with startup work.
setTimeout(() => {
  void campaignTick();
  setInterval(() => void campaignTick(), 60 * 1000);
}, 45 * 1000);

export default {
  port,
  fetch: app.fetch,
  // Synchronous AI endpoints (LinkedIn rebuild, batched task-note drafting) can
  // run well past Bun's 10s default idle timeout. Raise it so these requests
  // aren't cut off mid-flight. 120s comfortably covers a ~20-note batch.
  idleTimeout: 120,
};
