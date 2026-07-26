import { backfillAppliedJobs } from "../src/lib/backfillApplied";

async function main() {
  const { updated, totalWithSentOutreach } = await backfillAppliedJobs();

  if (totalWithSentOutreach === 0) {
    console.log("No jobs with sent outreaches found. Nothing to update.");
    return;
  }

  console.log(
    `Done. Updated ${updated} jobs to "applied" status (out of ${totalWithSentOutreach} with sent outreaches).`
  );
}

main().catch((e) => {
  console.error("Migration failed:", e);
  process.exit(1);
});
