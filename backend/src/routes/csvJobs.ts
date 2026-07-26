import { Hono } from "hono";
import Papa from "papaparse";
import { prisma } from "../prisma";
import { serialize } from "../lib/serialize";

import type { AppEnv } from "../lib/middleware";

/** Safely parse a JSON string into a string array, returning [] on failure. */
function parseJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter(Boolean).map(String) : [];
  } catch {
    return [];
  }
}

/**
 * Flexibly extract a value from a CSV row by trying multiple header variations.
 * Matches case-insensitively and trims whitespace from both keys and values.
 */
function csvField(row: Record<string, string>, ...candidates: string[]): string {
  const normalizedKeys = Object.keys(row).map((k) => ({ original: k, lower: k.toLowerCase().trim() }));
  for (const candidate of candidates) {
    const target = candidate.toLowerCase().trim();
    const match = normalizedKeys.find((k) => k.lower === target);
    if (match) {
      const val = (row[match.original] ?? "").trim();
      if (val) return val;
    }
  }
  return "";
}

interface MatchBreakdown {
  title: number;
  location: number;
  skills: number;
  experience: number;
  total: number;
}

/**
 * Compute a keyword-based match score (0-100) for a CSV-uploaded job
 * against the client's profile fields.
 */
function computeMatchScore(
  jobTitle: string,
  jobLocation: string | null,
  jobDescription: string | null,
  clientProfile: {
    targetRoles: string | null;
    targetLocations: string | null;
    skills: string | null;
    yearsExperience: number | null;
  }
): { matchScore: number; breakdown: MatchBreakdown } {
  const targetRoles = parseJsonArray(clientProfile.targetRoles);
  const targetLocations = parseJsonArray(clientProfile.targetLocations);
  const clientSkills = parseJsonArray(clientProfile.skills);

  // --- Title match (0-40 pts) ---
  let titleScore = 0;
  if (targetRoles.length > 0) {
    // Collect all words from target roles
    const roleWords = targetRoles
      .flatMap((r) => r.toLowerCase().split(/\s+/))
      .filter((w) => w.length > 1);
    const uniqueRoleWords = [...new Set(roleWords)];
    if (uniqueRoleWords.length > 0) {
      const titleLower = jobTitle.toLowerCase();
      const matchedWords = uniqueRoleWords.filter((w) => titleLower.includes(w));
      titleScore = Math.min(
        Math.round((matchedWords.length / uniqueRoleWords.length) * 40),
        40
      );
    }
  }

  // --- Location match (0-20 pts) ---
  let locationScore = 0;
  if (targetLocations.length > 0 && jobLocation) {
    const locLower = jobLocation.toLowerCase();
    const matched = targetLocations.some((tl) =>
      locLower.includes(tl.toLowerCase())
    );
    if (matched) locationScore = 20;
  }

  // --- Skills match (0-20 pts) ---
  let skillsScore = 0;
  if (clientSkills.length > 0 && jobDescription) {
    const descLower = jobDescription.toLowerCase();
    const matchedSkills = clientSkills.filter((s) =>
      descLower.includes(s.toLowerCase())
    );
    skillsScore = Math.round(Math.min(matchedSkills.length / 3, 1) * 20);
  }

  // --- Experience match (0-20 pts) ---
  let experienceScore = 0;
  if (clientProfile.yearsExperience != null) {
    experienceScore = 20;
  }

  const total = titleScore + locationScore + skillsScore + experienceScore;

  return {
    matchScore: total,
    breakdown: {
      title: titleScore,
      location: locationScore,
      skills: skillsScore,
      experience: experienceScore,
      total,
    },
  };
}

/**
 * Detect the likely source platform based on CSV column headers.
 */
function detectPlatform(columns: string[]): string {
  const cols = new Set(columns.map((c) => c.toLowerCase().trim()));

  // LinkedIn: "company name", "detail url", "primary description"
  if (
    cols.has("company name") &&
    cols.has("detail url") &&
    cols.has("primary description")
  ) {
    return "linkedin";
  }

  // Naukri: "designation", "company / organization", "offered ctc", "functional area"
  if (
    cols.has("designation") &&
    (cols.has("company / organization") || cols.has("offered ctc") || cols.has("functional area"))
  ) {
    return "naukri";
  }

  // Indeed: "job title", "company", "salary", "rating"
  if (
    cols.has("job title") &&
    cols.has("company") &&
    cols.has("salary") &&
    cols.has("rating")
  ) {
    return "indeed";
  }

  // Instahyre: "role", "company", "applied on"
  if (
    cols.has("role") &&
    cols.has("company") &&
    cols.has("applied on")
  ) {
    return "instahyre";
  }

  // Wellfound: "company", "role", "salary bracket"
  if (
    cols.has("company") &&
    cols.has("role") &&
    cols.has("salary bracket")
  ) {
    return "wellfound";
  }

  return "unknown";
}

const csvJobsRouter = new Hono<AppEnv>();

// POST /upload — upload a CSV of jobs (multi-platform) and save to JobMatch
csvJobsRouter.post("/upload", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json(
      { error: { message: "Unauthorized", code: "UNAUTHORIZED" } },
      401
    );
  }

  const body = await c.req.parseBody();
  const file = body["file"];
  const clientId = body["clientId"] as string | undefined;

  if (!file || !(file instanceof File)) {
    return c.json(
      { error: { message: "No file provided", code: "BAD_REQUEST" } },
      400
    );
  }

  if (!clientId) {
    return c.json(
      { error: { message: "clientId is required", code: "BAD_REQUEST" } },
      400
    );
  }

  // Validate file is CSV
  const isCsv =
    file.type === "text/csv" ||
    file.type === "application/vnd.ms-excel" ||
    file.name?.endsWith(".csv");

  if (!isCsv) {
    return c.json(
      { error: { message: "Only CSV files are supported", code: "BAD_REQUEST" } },
      400
    );
  }

  // Verify the client exists and fetch profile for scoring
  const client = await prisma.client.findUnique({
    where: { id: clientId },
    select: {
      id: true,
      targetRoles: true,
      targetLocations: true,
      skills: true,
      yearsExperience: true,
    },
  });
  if (!client) {
    return c.json(
      { error: { message: "Client not found", code: "NOT_FOUND" } },
      404
    );
  }

  const text = await file.text();

  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
  });

  if (parsed.errors.length > 0 && parsed.data.length === 0) {
    return c.json(
      {
        error: {
          message: `CSV parsing failed: ${parsed.errors[0]?.message ?? "unknown error"}`,
          code: "PARSE_ERROR",
        },
      },
      400
    );
  }

  let saved = 0;
  let skippedMissing = 0;
  let skippedDuplicate = 0;
  const createdJobs: { id: string; company: string; jobTitle: string }[] = [];

  // Detect source platform from CSV columns
  const csvColumns = Object.keys(parsed.data[0] ?? {});
  const detectedPlatform = detectPlatform(csvColumns);

  for (const row of parsed.data) {
    // --- Job Title (expanded aliases) ---
    const jobTitle = csvField(
      row,
      "Title", "Job Title", "Role", "Position", "Position Title", "Designation",
      "Job Role", "Vacancy", "Opening", "Function Title", "Profile",
      "Functional Area", "Role Category"
    );

    // --- Company (expanded aliases) ---
    const company = csvField(
      row,
      "Company Name", "Company", "Organization", "Employer",
      "Company name", "Hiring Company", "Firm", "Organisation",
      "Recruiter Company", "Company / Organization"
    );

    if (!jobTitle || !company) {
      skippedMissing++;
      continue;
    }

    // --- URL (expanded aliases) ---
    const jobUrl = csvField(
      row,
      "Detail URL", "URL", "Job URL", "Link", "Job Link", "Apply URL",
      "Posting URL", "Application Link", "Apply Link", "Job Posting URL",
      "Source URL", "Original URL", "Page URL"
    ) || null;

    // --- Duplicate detection (improved) ---
    // If URL is present, dedup by clientId + jobUrl against csv_upload source only
    // If no URL, fall back to clientId + company + jobTitle against csv_upload source
    let existing;
    if (jobUrl) {
      existing = await prisma.jobMatch.findFirst({
        where: { clientId, jobUrl, source: "csv_upload" },
      });
    } else {
      existing = await prisma.jobMatch.findFirst({
        where: { clientId, company, jobTitle, source: "csv_upload" },
      });
    }
    if (existing) {
      skippedDuplicate++;
      continue;
    }

    // --- Date (expanded aliases) ---
    const rawDate = csvField(
      row,
      "Created At", "Date", "Posted Date", "Posted At", "Date Posted", "Created",
      "Applied On", "Apply Date", "Submission Date", "Published", "Published Date",
      "Date Added", "Upload Date", "Last Updated"
    );
    let postedAt: Date | null = null;
    if (rawDate) {
      const d = new Date(rawDate);
      if (!isNaN(d.getTime())) postedAt = d;
    }

    // --- Description (expanded aliases) ---
    const description = csvField(
      row,
      "Description", "Primary Description", "Job Description", "Details",
      "Role Description", "Responsibilities", "About the role", "JD",
      "Job Detail", "Snippet", "Summary"
    ) || null;

    // --- Location (expanded aliases) ---
    const location = csvField(
      row,
      "Location", "City", "Job Location",
      "Work Location", "Job City", "Place", "City/Town",
      "Office Location", "Region", "Area", "State"
    ) || null;

    // --- Company Logo (expanded aliases) ---
    const companyLogo = csvField(
      row,
      "Company Logo", "Logo", "Logo URL",
      "Company Image", "Image URL", "Avatar", "Employer Logo"
    ) || null;

    // --- Salary (new extraction) ---
    const salaryRange = csvField(
      row,
      "Salary", "Salary Range", "Compensation", "CTC", "Offered CTC",
      "Pay", "Min Salary", "Max Salary", "Package", "Annual CTC",
      "Expected CTC", "Salary Bracket"
    ) || null;

    // --- Work Type / Employment Type (new extraction) ---
    const workType = csvField(
      row,
      "Employment Type", "Job Type", "Work Type", "Work Mode", "Type",
      "Full-time/Part-time", "Remote", "Hybrid", "Onsite", "Work Model"
    ) || null;

    // --- Experience Required (new extraction) ---
    const experienceRequired = csvField(
      row,
      "Experience", "Experience Required", "Min Experience",
      "Years of Experience", "Exp Required", "Total Experience"
    ) || null;

    // Build a metadata appendix for fields that have no dedicated DB column
    const metadataLines: string[] = [];
    if (workType) metadataLines.push(`Work Type: ${workType}`);
    if (experienceRequired) metadataLines.push(`Experience Required: ${experienceRequired}`);

    // Append metadata to description if we have extra fields
    let fullDescription = description;
    if (metadataLines.length > 0) {
      const appendix = "\n\n---\n" + metadataLines.join("\n");
      fullDescription = (description ?? "") + appendix;
    }

    // --- Compute match score BEFORE create (single DB round-trip) ---
    const { matchScore, breakdown } = computeMatchScore(
      jobTitle,
      location,
      fullDescription,
      client
    );

    const job = await prisma.jobMatch.create({
      data: {
        clientId,
        jobTitle,
        company,
        companyLogo,
        location,
        jobUrl,
        jobDescription: fullDescription,
        salaryRange,
        postedAt,
        source: "csv_upload",
        status: "new",
        matchScore,
        matchReason: JSON.stringify(breakdown),
      },
    });

    createdJobs.push({ id: job.id, company: job.company, jobTitle: job.jobTitle });
    saved++;
  }

  // Create activity record
  if (saved > 0) {
    const skipped = skippedMissing + skippedDuplicate;
    await prisma.activity.create({
      data: {
        clientId,
        csmId: user.id,
        type: "job_added",
        title: `Uploaded ${saved} jobs from CSV`,
        description: `${saved} saved, ${skippedDuplicate} duplicates, ${skippedMissing} missing title/company`,
      },
    });
  }

  const skipped = skippedMissing + skippedDuplicate;
  return c.json({
    data: {
      saved,
      skipped,
      skippedMissing,
      skippedDuplicate,
      total: parsed.data.length,
      detectedColumns: csvColumns,
      detectedPlatform,
    },
  });
});

// GET / — list CSV-uploaded jobs for a client
csvJobsRouter.get("/", async (c) => {
  const clientId = c.req.query("clientId");
  if (!clientId) {
    return c.json(
      { error: { message: "clientId is required", code: "BAD_REQUEST" } },
      400
    );
  }

  // Build where clause with optional date/unscheduled filters
  const showAll = c.req.query("showAll") === "true";
  const whereClause: Record<string, unknown> = {
    clientId,
    source: "csv_upload",
    // When showAll=true, don't apply any status filter.
    // Default: only exclude "rejected" so acted-upon jobs remain visible.
    ...(showAll ? {} : { status: { notIn: ["rejected"] } }),
  };

  const dateParam = c.req.query("date");
  const unscheduledParam = c.req.query("unscheduled");

  if (dateParam) {
    const startOfDay = new Date(`${dateParam}T00:00:00.000Z`);
    const startOfNextDay = new Date(startOfDay);
    startOfNextDay.setUTCDate(startOfNextDay.getUTCDate() + 1);
    whereClause.scheduledDate = {
      gte: startOfDay,
      lt: startOfNextDay,
    };
  } else if (unscheduledParam === "true") {
    whereClause.scheduledDate = null;
  }

  const addedTodayParam = c.req.query("addedToday");
  const addedThisWeekParam = c.req.query("addedThisWeek");

  if (addedTodayParam === "true") {
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);
    const todayEnd = new Date(todayStart);
    todayEnd.setUTCDate(todayEnd.getUTCDate() + 1);
    whereClause.createdAt = { gte: todayStart, lt: todayEnd };
  } else if (addedThisWeekParam === "true") {
    const now = new Date();
    const dayOfWeek = now.getUTCDay();
    const weekStart = new Date(now);
    weekStart.setUTCDate(weekStart.getUTCDate() - dayOfWeek);
    weekStart.setUTCHours(0, 0, 0, 0);
    whereClause.createdAt = { gte: weekStart };
  }

  const jobs = await prisma.jobMatch.findMany({
    where: whereClause,
    orderBy: [{ matchScore: "desc" }, { createdAt: "desc" }],
  });

  // Fetch per-status outreach counts for all returned jobs in one query
  const outreachCounts = await prisma.outreach.groupBy({
    by: ["jobMatchId", "status"],
    where: {
      jobMatchId: { in: jobs.map((j) => j.id) },
    },
    _count: true,
  });

  // Build lookup: jobMatchId -> { queued, sent, total }
  const countMap = new Map<string, { queued: number; sent: number; total: number }>();
  for (const row of outreachCounts) {
    if (!row.jobMatchId) continue;
    const entry = countMap.get(row.jobMatchId) ?? { queued: 0, sent: 0, total: 0 };
    entry.total += row._count;
    if (row.status === "queued") entry.queued += row._count;
    if (row.status === "sent") entry.sent += row._count;
    countMap.set(row.jobMatchId, entry);
  }

  return c.json({
    data: jobs.map((j) => {
      const counts = countMap.get(j.id) ?? { queued: 0, sent: 0, total: 0 };
      return {
        ...serialize(j),
        outreachQueuedCount: counts.queued,
        outreachSentCount: counts.sent,
        outreachTotalCount: counts.total,
      };
    }),
  });
});

// POST /schedule-batch — batch-schedule jobs to a specific date
csvJobsRouter.post("/schedule-batch", async (c) => {
  const body = await c.req.json();
  const { jobIds, date } = body as { jobIds: string[]; date: string };

  if (!jobIds?.length || !date) {
    return c.json(
      { error: { message: "jobIds and date are required", code: "BAD_REQUEST" } },
      400
    );
  }

  const scheduledDate = new Date(date);
  await prisma.jobMatch.updateMany({
    where: { id: { in: jobIds } },
    data: { scheduledDate },
  });

  return c.json({ data: { updated: jobIds.length } });
});

export { csvJobsRouter };
