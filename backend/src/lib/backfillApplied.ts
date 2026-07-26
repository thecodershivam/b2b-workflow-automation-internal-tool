import { prisma } from "../prisma";

/** One-time migration: mark jobs with sent email outreaches as "applied". */
export async function backfillAppliedJobs() {
  const sentOutreaches = await prisma.outreach.findMany({
    where: {
      status: { in: ["sent", "replied"] },
      jobMatchId: { not: null },
    },
    select: { jobMatchId: true },
  });

  const jobIds = [...new Set(sentOutreaches.map((o) => o.jobMatchId!))];

  if (jobIds.length === 0) {
    return { updated: 0, totalWithSentOutreach: 0 };
  }

  const result = await prisma.jobMatch.updateMany({
    where: {
      id: { in: jobIds },
      status: { in: ["new", "shortlisted"] },
    },
    data: { status: "applied" },
  });

  return { updated: result.count, totalWithSentOutreach: jobIds.length };
}
