import { prisma } from "../prisma";

// ── Built-in SOP checklist items ──
// Seeded on boot (idempotent via seedKey upsert). Bumping SOP_SEED_VERSION
// refreshes their title/description/order on next start.

export const SOP_SEED_VERSION = 1;

interface BuiltInSopItem {
  seedKey: string;
  title: string;
  description: string;
  order: number;
}

const BUILT_IN_SOP_ITEMS: BuiltInSopItem[] = [
  {
    seedKey: "send-outreach",
    title: "Send today's outreach",
    description: "Open Daily Queue and send all queued emails for your clients.",
    order: 1,
  },
  {
    seedKey: "scan-replies",
    title: "Scan & handle replies",
    description: "Run a reply scan and action anyone who's interested.",
    order: 2,
  },
  {
    seedKey: "daily-ops",
    title: "Run Daily Ops",
    description: "Run the daily pipeline for each active client (scan → enrich → queue).",
    order: 3,
  },
  {
    seedKey: "linkedin-tasks",
    title: "Action LinkedIn tasks",
    description: "Generate and complete today's LinkedIn connect/message tasks.",
    order: 4,
  },
  {
    seedKey: "update-jobs",
    title: "Update job statuses",
    description:
      "Move jobs along the pipeline (applied / interviewing / offer) as they progress.",
    order: 5,
  },
  {
    seedKey: "review-campaigns",
    title: "Review scheduled campaigns",
    description: "Check upcoming scheduled sends and queued counts look right.",
    order: 6,
  },
];

export async function seedBuiltInSopItems(): Promise<void> {
  for (const item of BUILT_IN_SOP_ITEMS) {
    await prisma.sopItem.upsert({
      where: { seedKey: item.seedKey },
      update: {
        title: item.title,
        description: item.description,
        order: item.order,
        version: SOP_SEED_VERSION,
        isBuiltIn: true,
      },
      create: {
        seedKey: item.seedKey,
        title: item.title,
        description: item.description,
        order: item.order,
        version: SOP_SEED_VERSION,
        isBuiltIn: true,
      },
    });
  }
}
