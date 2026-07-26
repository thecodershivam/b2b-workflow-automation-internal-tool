import { randomBytes } from "crypto";
import { prisma } from "../prisma";
import {
  AI_REASONING_MODEL,
  chatCompletion,
  extractJson,
  isAiConfigured,
} from "./openai";

// Strip em/en dashes — forbidden in any client-facing copy.
function stripEmDashes(s: string): string {
  return s.replace(/—/g, ", ").replace(/–/g, ", ").replace(/ -- /g, ", ");
}

export interface WeekRange {
  weekStart: Date; // Monday 00:00:00.000
  weekEnd: Date; // Sunday 23:59:59.999
}

// Monday-anchored week boundaries relative to `ref`.
//   "current" → the week ref falls in.
//   "last"    → the most recently completed week (the default for reports).
export function weekRangeFor(ref: Date, which: "last" | "current" = "last"): WeekRange {
  const day = ref.getDay(); // 0 = Sun .. 6 = Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const currentMonday = new Date(ref);
  currentMonday.setDate(ref.getDate() + diffToMonday);
  currentMonday.setHours(0, 0, 0, 0);

  const weekStart = new Date(currentMonday);
  if (which === "last") weekStart.setDate(weekStart.getDate() - 7);

  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);
  weekEnd.setHours(23, 59, 59, 999);

  return { weekStart, weekEnd };
}

export function fmtRange(weekStart: Date, weekEnd: Date): string {
  const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
  return `${weekStart.toLocaleDateString("en-IN", opts)} to ${weekEnd.toLocaleDateString("en-IN", opts)}`;
}

interface Narrative {
  summary: string;
  highlights: string[];
  nextWeek: string[];
}

// Generate (or regenerate) a client's weekly report for the given window.
// Idempotent per (clientId, weekStart): re-running overwrites stats + narrative
// but preserves the existing shareToken and viewCount.
export async function generateWeeklyReport(
  clientId: string,
  weekStart: Date,
  weekEnd: Date,
  csmId: string | null
) {
  const client = await prisma.client.findUnique({ where: { id: clientId } });
  if (!client) throw new Error("Client not found");

  const window = { gte: weekStart, lte: weekEnd };

  const [outreachSent, replies, jobsAdded, followUps, interviews, linkedinDone, sentRows] =
    await Promise.all([
      prisma.outreach.count({ where: { clientId, sentAt: window } }),
      prisma.outreach.count({ where: { clientId, repliedAt: window } }),
      prisma.jobMatch.count({ where: { clientId, createdAt: window } }),
      prisma.outreach.count({ where: { clientId, sentAt: window, followUpNumber: { gt: 0 } } }),
      prisma.jobMatch.count({
        where: { clientId, status: { in: ["interviewing", "offer"] }, updatedAt: window },
      }),
      prisma.linkedinTask.count({ where: { clientId, status: "done", doneAt: window } }),
      prisma.outreach.findMany({
        where: { clientId, sentAt: window },
        select: { targetCompany: true },
        take: 30,
      }),
    ]);

  const companies = Array.from(
    new Set(sentRows.map((r) => r.targetCompany).filter((x): x is string => !!x))
  );

  const range = fmtRange(weekStart, weekEnd);

  // Default narrative — used when AI is unavailable or fails.
  let narrative: Narrative = {
    summary: stripEmDashes(
      `This week (${range}) we sent ${outreachSent} outreach message${outreachSent === 1 ? "" : "s"} on your behalf` +
        `${companies.length ? `, reaching teams at ${companies.slice(0, 5).join(", ")}` : ""}. ` +
        `You received ${replies} repl${replies === 1 ? "y" : "ies"}, and ${jobsAdded} new role${jobsAdded === 1 ? "" : "s"} were added to your pipeline.`
    ),
    highlights: [
      `${outreachSent} outreach message${outreachSent === 1 ? "" : "s"} sent`,
      `${replies} repl${replies === 1 ? "y" : "ies"} received`,
      `${jobsAdded} new role${jobsAdded === 1 ? "" : "s"} sourced`,
      ...(interviews > 0 ? [`${interviews} role${interviews === 1 ? "" : "s"} advanced to interview/offer`] : []),
    ],
    nextWeek: [
      "Continue targeted outreach to matched roles",
      "Follow up with contacts who have not yet replied",
    ],
  };

  if (isAiConfigured() && (outreachSent > 0 || jobsAdded > 0)) {
    const targetRoles: string[] = client.targetRoles ? JSON.parse(client.targetRoles) : [];
    try {
      const text = await chatCompletion({
        model: AI_REASONING_MODEL,
        maxTokens: 1200,
        cacheSystem: true,
        system:
          "You write warm, professional weekly progress reports for job seekers in India, on behalf of their RecruitOps career team. " +
          "ABSOLUTE RULES: (1) Never use em dashes or en dashes; use commas or periods. (2) No buzzwords (passionate, results-driven, synergy). " +
          "(3) Speak directly to the client as 'you'. (4) Be specific and encouraging, never generic filler. Return ONLY valid JSON.",
        prompt: `Write this client's weekly report.

=== CLIENT ===
Name: ${client.fullName}
Current role: ${client.currentRole ?? "N/A"}
Target roles: ${targetRoles.join(", ") || "N/A"}

=== WEEK (${range}) STATS ===
Outreach messages sent: ${outreachSent}
Follow-ups among those: ${followUps}
Replies received: ${replies}
New roles added to pipeline: ${jobsAdded}
Roles advanced to interview/offer: ${interviews}
LinkedIn connections actioned: ${linkedinDone}
Companies contacted: ${companies.slice(0, 12).join(", ") || "N/A"}

=== TASK ===
Return JSON:
{
  "summary": "2-4 sentence narrative of the week's work and momentum, addressed to the client",
  "highlights": ["3-5 specific bullet wins grounded in the numbers above"],
  "nextWeek": ["2-3 concrete things the team will focus on next week"]
}`,
      });
      const parsed = extractJson<Partial<Narrative>>(text);
      if (parsed?.summary) {
        narrative = {
          summary: stripEmDashes(parsed.summary),
          highlights: (parsed.highlights ?? narrative.highlights).map(stripEmDashes),
          nextWeek: (parsed.nextWeek ?? narrative.nextWeek).map(stripEmDashes),
        };
      }
    } catch (err) {
      console.error("[weeklyReports] AI narrative failed, using fallback:", err);
    }
  }

  const baseData = {
    weekEnd,
    outreachSent,
    replies,
    jobsAdded,
    followUps,
    interviews,
    linkedinDone,
    summary: narrative.summary,
    highlights: JSON.stringify(narrative.highlights),
    nextWeek: JSON.stringify(narrative.nextWeek),
    generatedBy: csmId,
    publishedAt: new Date(),
  };

  const report = await prisma.weeklyReport.upsert({
    where: { clientId_weekStart: { clientId, weekStart } },
    create: {
      clientId,
      weekStart,
      shareToken: randomBytes(18).toString("base64url"),
      ...baseData,
    },
    update: baseData, // shareToken + viewCount intentionally preserved
  });

  await prisma.activity.create({
    data: {
      clientId,
      csmId,
      type: "weekly_report",
      title: `Weekly report ready (${range})`,
      description: `${outreachSent} sent, ${replies} replies, ${jobsAdded} new roles.`,
    },
  });

  return report;
}
