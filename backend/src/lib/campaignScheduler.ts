// Phase 6 — Campaign scheduler tick. No external cron: the long-running Bun
// process calls campaignTick() on an interval (wired in src/index.ts). Each tick
// (1) promotes due "scheduled" follow-ups to "queued" and (2) launches any
// ScheduledCampaign whose sendAt has passed, sending its queued emails through
// the SAME throttled path as the manual "send all queued" batch.

import { prisma } from "../prisma";
import { queuedEmailWhere, sendOutreachById } from "./outreachSend";

// Guards against overlapping ticks — a long-running campaign can outlast the
// 60s interval, so we skip a tick that fires while one is still in flight.
let isTicking = false;

// (a) Same logic as the /process-scheduled route: move due follow-ups from
// "scheduled" → "queued" so they become eligible for sending.
async function promoteDueScheduled(): Promise<void> {
  const now = new Date();
  const result = await prisma.outreach.updateMany({
    where: { status: "scheduled", scheduledFor: { lte: now } },
    data: { status: "queued" },
  });
  if (result.count > 0) {
    console.log(`[CampaignScheduler] Promoted ${result.count} scheduled follow-up(s) to queued`);
  }
}

// (b) Launch any pending campaign whose sendAt has passed, oldest first, one at
// a time (each fully awaited).
async function launchDueCampaigns(): Promise<void> {
  const now = new Date();
  const due = await prisma.scheduledCampaign.findMany({
    where: { status: "pending", sendAt: { lte: now } },
    orderBy: { sendAt: "asc" },
  });

  if (due.length === 0) return;

  // Fallback CSM for activity attribution when a campaign has no createdById.
  let fallbackUserId: string | null = null;

  for (const campaign of due) {
    try {
      await runCampaign(campaign.id, async () => {
        if (fallbackUserId) return fallbackUserId;
        const user = await prisma.user.findFirst({ select: { id: true } });
        fallbackUserId = user?.id ?? null;
        return fallbackUserId;
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[CampaignScheduler] Campaign ${campaign.id} failed:`, message);
      await prisma.scheduledCampaign
        .update({
          where: { id: campaign.id },
          data: { status: "failed", error: message, completedAt: new Date() },
        })
        .catch(() => {});
    }
  }
}

async function runCampaign(
  campaignId: string,
  getFallbackUserId: () => Promise<string | null>
): Promise<void> {
  const campaign = await prisma.scheduledCampaign.findUnique({ where: { id: campaignId } });
  if (!campaign || campaign.status !== "pending") return;

  await prisma.scheduledCampaign.update({
    where: { id: campaignId },
    data: { status: "running", startedAt: new Date() },
  });

  const scope = campaign.scope === "client" ? "client" : "all";
  const items = await prisma.outreach.findMany({
    where: queuedEmailWhere(scope, campaign.clientId ?? null),
    orderBy: [{ clientId: "asc" }, { createdAt: "asc" }],
  });

  if (items.length === 0) {
    await prisma.scheduledCampaign.update({
      where: { id: campaignId },
      data: { status: "done", total: 0, completedAt: new Date() },
    });
    console.log(`[CampaignScheduler] Campaign ${campaignId} had no queued emails — marked done`);
    return;
  }

  await prisma.scheduledCampaign.update({
    where: { id: campaignId },
    data: { total: items.length },
  });
  console.log(`[CampaignScheduler] Launching campaign ${campaignId}: ${items.length} email(s)`);

  // csmId for sendOutreachById / activity logging. Activity.csmId is nullable in
  // the schema, but we prefer a real id for attribution: use createdById, else
  // fall back to the first user found.
  const csmId = campaign.createdById ?? (await getFallbackUserId());

  let sent = 0;
  let failed = 0;
  let cancelled = false;

  for (let i = 0; i < items.length; i++) {
    // Re-check the campaign status from DB before each send — a /cancel request
    // sets status="cancelled" and we stop the loop here.
    const fresh = await prisma.scheduledCampaign.findUnique({
      where: { id: campaignId },
      select: { status: true },
    });
    if (!fresh || fresh.status === "cancelled") {
      cancelled = true;
      break;
    }

    const item = items[i]!;
    const res = await sendOutreachById(item.id, csmId ?? "");
    if (res.ok) {
      sent++;
    } else {
      failed++;
    }

    // Persist counters each iteration — low volume, so this is fine.
    await prisma.scheduledCampaign.update({
      where: { id: campaignId },
      data: { sent, failed },
    });

    // Wait between sends (skip after the last one). Same jitter as runSendBatch.
    if (i < items.length - 1) {
      const jitter =
        campaign.jitterSeconds > 0
          ? Math.floor(Math.random() * (campaign.jitterSeconds + 1))
          : 0;
      const waitSec = campaign.intervalSeconds + jitter;
      // Sleep in 1s chunks so a cancel takes effect reasonably quickly.
      for (let s = 0; s < waitSec; s++) {
        const c = await prisma.scheduledCampaign.findUnique({
          where: { id: campaignId },
          select: { status: true },
        });
        if (!c || c.status === "cancelled") {
          cancelled = true;
          break;
        }
        await new Promise((r) => setTimeout(r, 1000));
      }
      if (cancelled) break;
    }
  }

  await prisma.scheduledCampaign.update({
    where: { id: campaignId },
    data: {
      status: cancelled ? "cancelled" : "done",
      sent,
      failed,
      completedAt: new Date(),
    },
  });
  console.log(
    `[CampaignScheduler] Campaign ${campaignId} ${cancelled ? "cancelled" : "done"}: sent=${sent} failed=${failed}`
  );
}

export async function campaignTick(): Promise<void> {
  if (isTicking) return;
  isTicking = true;
  try {
    await promoteDueScheduled();
    await launchDueCampaigns();
  } catch (err) {
    console.error("[CampaignScheduler] tick error:", err);
  } finally {
    isTicking = false;
  }
}
