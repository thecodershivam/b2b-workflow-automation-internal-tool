// Shared outreach send logic. Extracted from src/routes/outreach.ts so the
// campaign scheduler (src/lib/campaignScheduler.ts) can send emails through the
// EXACT same code path as the manual "send all queued" batch sender. Behavior
// here must stay identical to what the routes relied on previously.

import nodemailer from "nodemailer";
import { prisma } from "../prisma";
import {
  buildSlotsFromOutreach,
  categorizeDM,
  getTemplate,
  renderTemplate,
  seniorityFromYears,
} from "./templates";

export async function markJobAsApplied(jobMatchId: string | null | undefined) {
  if (!jobMatchId) return;
  await prisma.jobMatch.update({
    where: { id: jobMatchId },
    data: { status: "applied" },
  });
}

// Auto-schedule day-3 and day-7 follow-ups using the template library.
// This used to fire a Sonnet API call per send — replaced with slot-fill
// templates to save ~40-50% of the Sonnet spend in the outreach flow.
export async function generateAndScheduleFollowUps(outreachId: string, csmId?: string) {
  const outreach = await prisma.outreach.findUnique({
    where: { id: outreachId },
    include: { client: true, jobMatch: true },
  });
  if (!outreach || outreach.channel !== "email") return;
  if (outreach.followUpNumber > 0) return;

  try {
    const dmCategory = categorizeDM(outreach.targetTitle);
    const slots = buildSlotsFromOutreach(outreach);

    const seniorityBand = seniorityFromYears(outreach.client.yearsExperience);
    const [tpl1, tpl2] = await Promise.all([
      getTemplate({ kind: "followup1", dmCategory, clientId: outreach.clientId, seniorityBand }),
      getTemplate({ kind: "followup2", dmCategory, clientId: outreach.clientId, seniorityBand }),
    ]);

    if (!tpl1 || !tpl2) {
      // Templates not seeded yet — skip silently rather than fall back to AI
      // (the seeder runs on every startup, so this is only hit before first boot).
      console.warn(
        `[outreach] Follow-up templates missing (kind=followup1/2, dmCategory=${dmCategory}) — skipping auto follow-ups for ${outreach.id}`
      );
      return;
    }

    const sentAt = outreach.sentAt ?? new Date();
    const day3 = new Date(sentAt);
    day3.setDate(day3.getDate() + 3);
    const day7 = new Date(sentAt);
    day7.setDate(day7.getDate() + 7);

    await prisma.outreach.createMany({
      data: [
        {
          clientId: outreach.clientId,
          jobMatchId: outreach.jobMatchId,
          channel: outreach.channel,
          targetName: outreach.targetName,
          targetTitle: outreach.targetTitle,
          targetCompany: outreach.targetCompany,
          targetEmail: outreach.targetEmail,
          targetLinkedin: outreach.targetLinkedin,
          subject: renderTemplate(tpl1.subjectTemplate, slots),
          message: renderTemplate(tpl1.bodyTemplate, slots),
          status: "scheduled",
          scheduledFor: day3,
          followUpOf: outreach.id,
          followUpNumber: 1,
          attachmentName: outreach.attachmentName,
          attachmentData: outreach.attachmentData,
        },
        {
          clientId: outreach.clientId,
          jobMatchId: outreach.jobMatchId,
          channel: outreach.channel,
          targetName: outreach.targetName,
          targetTitle: outreach.targetTitle,
          targetCompany: outreach.targetCompany,
          targetEmail: outreach.targetEmail,
          targetLinkedin: outreach.targetLinkedin,
          subject: renderTemplate(tpl2.subjectTemplate, slots),
          message: renderTemplate(tpl2.bodyTemplate, slots),
          status: "scheduled",
          scheduledFor: day7,
          followUpOf: outreach.id,
          followUpNumber: 2,
          attachmentName: outreach.attachmentName,
          attachmentData: outreach.attachmentData,
        },
      ],
    });

    if (csmId) {
      await prisma.activity.create({
        data: {
          clientId: outreach.clientId,
          csmId,
          type: "followups_scheduled",
          title: `Auto-scheduled template follow-ups (${dmCategory}) for ${outreach.targetName}`,
        },
      });
    }
  } catch (err) {
    console.error("[outreach] Failed to schedule template follow-ups:", err);
  }
}

export async function cancelScheduledFollowUps(originalOutreachId: string) {
  await prisma.outreach.deleteMany({
    where: {
      followUpOf: originalOutreachId,
      status: "scheduled",
    },
  });
}

export function buildAttachments(outreach: { attachmentName?: string | null; attachmentData?: string | null }) {
  if (!outreach.attachmentName || !outreach.attachmentData) return undefined;
  return [
    {
      filename: outreach.attachmentName,
      content: Buffer.from(outreach.attachmentData, "base64"),
    },
  ];
}

// Send a single queued outreach via the client's Gmail SMTP. Shared by the
// per-email send route and the throttled batch sender. Returns a result
// object instead of an HTTP response so all callers can handle it.
export type SendOutcome =
  | { ok: true; outreachId: string }
  | { ok: false; code: string; message: string };

export async function sendOutreachById(id: string, csmId: string): Promise<SendOutcome> {
  const outreach = await prisma.outreach.findUnique({
    where: { id },
    include: { client: true },
  });
  if (!outreach) return { ok: false, code: "NOT_FOUND", message: "Outreach not found" };
  if (outreach.channel !== "email")
    return { ok: false, code: "BAD_REQUEST", message: "Only email outreach can be sent via SMTP" };
  if (!outreach.targetEmail)
    return { ok: false, code: "BAD_REQUEST", message: "No target email address" };

  const gmail = await prisma.clientGmail.findFirst({
    where: { clientId: outreach.clientId, isDefault: true },
  });
  if (!gmail)
    return { ok: false, code: "NO_GMAIL", message: "No Gmail account connected for this client." };
  if (!gmail.verifiedAt)
    return { ok: false, code: "UNVERIFIED", message: "Gmail account not verified." };

  try {
    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      auth: { user: gmail.email, pass: gmail.appPassword },
    });

    await transporter.sendMail({
      from: `"${outreach.client.fullName}" <${gmail.email}>`,
      to: outreach.targetEmail,
      subject: outreach.subject ?? `Regarding ${outreach.targetCompany ?? "opportunity"}`,
      text: outreach.message,
      html: outreach.message.replace(/\n/g, "<br>"),
      attachments: buildAttachments(outreach),
    });

    await prisma.outreach.update({
      where: { id },
      data: { status: "sent", sentAt: new Date() },
    });
    await markJobAsApplied(outreach.jobMatchId);
    await prisma.activity.create({
      data: {
        clientId: outreach.clientId,
        csmId,
        type: "outreach_sent",
        title: `Sent email to ${outreach.targetName} via ${gmail.email}`,
      },
    });
    generateAndScheduleFollowUps(id, csmId);

    return { ok: true, outreachId: id };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to send email";
    return { ok: false, code: "SEND_FAILED", message };
  }
}

// Where-clause for queued, sendable email outreaches. Shared by the manual
// batch sender, the campaign scheduler, and the campaign preview count.
export function queuedEmailWhere(scope: "all" | "client", clientId: string | null) {
  return {
    status: "queued",
    channel: "email",
    targetEmail: { not: null },
    ...(scope === "client" && clientId ? { clientId } : {}),
  };
}
