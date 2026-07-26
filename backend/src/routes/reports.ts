import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { prisma } from "../prisma";
import { serialize } from "../lib/serialize";
import { requireAuth, type AppEnv } from "../lib/middleware";
import { AI_PARSE_MODEL, chatCompletion, isAiConfigured } from "../lib/openai";

const router = new Hono<AppEnv>();

router.get("/", async (c) => {
  const clientId = c.req.query("clientId");
  if (!clientId) {
    return c.json({ error: { message: "clientId required", code: "BAD_REQUEST" } }, 400);
  }
  const reports = await prisma.dailyReport.findMany({
    where: { clientId },
    orderBy: { date: "desc" },
    take: 30,
  });
  return c.json({ data: reports.map(serialize) });
});

// Generate today's report for a client
router.post(
  "/generate",
  zValidator("json", z.object({ clientId: z.string() })),
  async (c) => {
    const { clientId } = c.req.valid("json");

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const client = await prisma.client.findUnique({ where: { id: clientId } });
    if (!client) {
      return c.json({ error: { message: "Client not found", code: "NOT_FOUND" } }, 404);
    }

    const [sentToday, repliesToday, jobsAddedToday, followUpsToday, activities] =
      await Promise.all([
        prisma.outreach.findMany({
          where: {
            clientId,
            sentAt: { gte: today, lt: tomorrow },
          },
          include: { jobMatch: { select: { jobTitle: true, company: true } } },
        }),
        prisma.outreach.count({
          where: {
            clientId,
            repliedAt: { gte: today, lt: tomorrow },
          },
        }),
        prisma.jobMatch.count({
          where: { clientId, createdAt: { gte: today, lt: tomorrow } },
        }),
        prisma.outreach.count({
          where: {
            clientId,
            sentAt: { gte: today, lt: tomorrow },
            followUpNumber: { gt: 0 },
          },
        }),
        prisma.activity.findMany({
          where: { clientId, createdAt: { gte: today, lt: tomorrow } },
          orderBy: { createdAt: "desc" },
        }),
      ]);

    let summary = `Today we sent ${sentToday.length} outreach efforts on your behalf. ${repliesToday} replies received. ${jobsAddedToday} new jobs added to your pipeline.`;
    let highlights: string[] = [];

    if (isAiConfigured() && sentToday.length > 0) {
      try {
        const text = await chatCompletion({
          model: AI_PARSE_MODEL,
          maxTokens: 600,
          system:
            "You write friendly, encouraging daily progress summaries for job seekers in India. Return JSON only.",
          prompt: `Write a daily summary for ${client.fullName}:
- Outreaches sent today: ${sentToday.length}
- Companies: ${sentToday.slice(0, 8).map((o) => o.targetCompany ?? "?").join(", ")}
- Replies: ${repliesToday}
- New jobs added: ${jobsAddedToday}
- Follow-ups sent: ${followUpsToday}

Return JSON: { "summary": "2-3 sentence narrative", "highlights": ["3-5 specific bullet points"] }`,
        });
        const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
        const body = fenced?.[1] ?? text;
        const parsed = JSON.parse(body.trim());
        summary = parsed.summary || summary;
        highlights = parsed.highlights || [];
      } catch {
        // fall back to default summary
      }
    }

    const report = await prisma.dailyReport.create({
      data: {
        clientId,
        date: today,
        outreachCount: sentToday.length,
        jobsAddedCount: jobsAddedToday,
        repliesCount: repliesToday,
        followUpsCount: followUpsToday,
        summary,
        highlights: JSON.stringify(highlights),
      },
    });

    return c.json({ data: serialize(report) });
  }
);

// CSM overview: across all assigned clients
router.get("/csm/overview", async (c) => {
  const user = c.get("user")!;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const sevenDaysAgo = new Date(today);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const [clients, totalClients, sentLast7, repliesLast7, queuedNow] = await Promise.all([
    prisma.client.findMany({
      where: { assignedCsmId: user.id },
      select: { id: true, fullName: true, status: true, currentRole: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.client.count({ where: { assignedCsmId: user.id } }),
    prisma.outreach.count({
      where: {
        client: { assignedCsmId: user.id },
        sentAt: { gte: sevenDaysAgo },
      },
    }),
    prisma.outreach.count({
      where: {
        client: { assignedCsmId: user.id },
        repliedAt: { gte: sevenDaysAgo },
      },
    }),
    prisma.outreach.count({
      where: {
        client: { assignedCsmId: user.id },
        status: "queued",
      },
    }),
  ]);

  return c.json({
    data: {
      totalClients,
      sentLast7,
      repliesLast7,
      queuedNow,
      clients: clients.map(serialize),
    },
  });
});

export { router as reportsRouter };
