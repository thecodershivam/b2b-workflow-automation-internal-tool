import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { randomUUID } from "crypto";
import path from "path";
import { writeFile, mkdir } from "fs/promises";
import { prisma } from "../prisma";
import { serialize } from "../lib/serialize";
import { OnboardingSchema } from "../types";
import { AI_PARSE_MODEL, chatCompletion, extractJson, isAiConfigured } from "../lib/openai";

// Public routes - accessible by anyone, no auth.
const router = new Hono();

// ============= ONBOARDING =============

router.post("/onboard", zValidator("json", OnboardingSchema), async (c) => {
  const data = c.req.valid("json");

  const arrayFields = [
    "targetRoles",
    "targetLocations",
    "targetIndustries",
    "targetCompanies",
    "blockedCompanies",
    "skills",
    "employmentType",
  ] as const;

  const dbData: Record<string, unknown> = {
    fullName: data.fullName,
    email: data.email,
    phone: data.phone,
    whatsapp: data.whatsapp,
    location: data.location,
    linkedinUrl: data.linkedinUrl,
    currentRole: data.currentRole,
    currentCompany: data.currentCompany,
    yearsExperience: data.yearsExperience,
    originalCvText: data.originalCvText,
    employmentStatus: data.employmentStatus,
    currentCtc: data.currentCtc,
    workMode: data.workMode,
    seniority: data.seniority,
    minSalaryLpa: data.minSalaryLpa,
    maxSalaryLpa: data.maxSalaryLpa,
    noticePeriod: data.noticePeriod,
    originalCvUrl: data.originalCvFilename,
    packageType: data.packageType ?? "30-day-sprint",
    status: "onboarding",
  };

  for (const field of arrayFields) {
    if (data[field]) {
      dbData[field] = JSON.stringify(data[field]);
    }
  }

  const client = await prisma.client.create({ data: dbData as any });

  await prisma.activity.create({
    data: {
      clientId: client.id,
      type: "onboarding_submitted",
      title: `${data.fullName} submitted onboarding form`,
    },
  });

  return c.json({
    data: { publicSlug: client.publicSlug, clientId: client.id },
  });
});

router.post("/onboard/upload-cv", async (c) => {
  const body = await c.req.parseBody();
  const file = body["file"];

  if (!file || !(file instanceof File)) {
    return c.json(
      { error: { message: "No file provided", code: "BAD_REQUEST" } },
      400
    );
  }

  const name = file.name.toLowerCase();
  const mime = file.type;
  let text: string;

  // Read arrayBuffer once and reuse for both text extraction and file saving
  const arrayBuf = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuf);

  try {
    if (mime === "application/pdf" || name.endsWith(".pdf")) {
      const pdfParse = (await import("pdf-parse/lib/pdf-parse.js")).default;
      const pdf = await pdfParse(buffer);
      text = pdf.text;
    } else if (
      mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      name.endsWith(".docx")
    ) {
      const mammoth = await import("mammoth");
      const result = await mammoth.extractRawText({ buffer });
      text = result.value;
    } else if (
      mime === "application/msword" || name.endsWith(".doc")
    ) {
      try {
        const mammoth = await import("mammoth");
        const result = await mammoth.extractRawText({ buffer });
        text = result.value;
      } catch {
        text = buffer.toString("utf-8");
      }
    } else {
      text = buffer.toString("utf-8");
    }
  } catch (err) {
    console.error("[onboard/upload-cv] extraction error:", err);
    return c.json(
      { error: { message: "Failed to extract text from file", code: "PARSE_ERROR" } },
      400
    );
  }

  if (text.trim().length < 30) {
    return c.json(
      { error: { message: "Could not extract enough text from file", code: "PARSE_ERROR" } },
      400
    );
  }

  // Save original CV file to disk
  const cvDir = process.env.ENVIRONMENT === "production" ? "/data/cvs" : "./data/cvs";
  await mkdir(cvDir, { recursive: true });
  const ext = path.extname(file.name) || ".pdf";
  const filename = `${randomUUID()}${ext}`;
  const filepath = path.join(cvDir, filename);
  await writeFile(filepath, buffer);

  return c.json({ data: { text, filename } });
});

router.post(
  "/onboard/parse-cv",
  zValidator("json", z.object({ cvText: z.string().min(20), currentCtc: z.number().optional() })),
  async (c) => {
    const { cvText, currentCtc } = c.req.valid("json");

    if (!isAiConfigured()) {
      return c.json({ data: {} });
    }

    try {
      const ctcLine = currentCtc != null ? `\nCurrent CTC: ${currentCtc} LPA\n` : "";
      const prompt = `Analyze this CV/resume and extract structured information. Return ONLY valid JSON with these fields (omit any you can't determine):

{
  "currentRole": "their most recent job title",
  "currentCompany": "their most recent employer",
  "yearsExperience": number (estimate total years of professional experience),
  "targetRoles": ["2-5 job titles they'd be a good fit for based on their experience"],
  "skills": ["top 10-15 key technical and professional skills"],
  "seniority": "entry" | "mid" | "senior" | "staff" | "principal",
  "targetLocations": ["locations mentioned or implied"],
  "targetIndustries": ["2-5 industries they have experience in or would fit"],
  "minSalaryLpa": number (suggest realistic minimum salary in LPA for the Indian market; if Current CTC is provided use a 20% hike as baseline),
  "maxSalaryLpa": number (suggest maximum salary in LPA; roughly 40-50% hike over current CTC or market rate for the role+experience),
  "workMode": "remote" | "hybrid" | "onsite" | "any" (infer from CV signals like remote roles history or location patterns; default to "any" if unclear),
  "noticePeriod": "string like 30 days, 60 days, Immediate (extract if mentioned in CV, otherwise omit)",
  "blockedCompanies": ["current and recent past employers the user likely does not want to re-apply to"]
}
${ctcLine}
CV text:
${cvText.slice(0, 8000)}`;

      const text = await chatCompletion({
        model: AI_PARSE_MODEL,
        prompt,
        temperature: 0.3,
      });

      console.log("[onboard/parse-cv] AI response length:", text.length);
      const parsed = extractJson(text);
      return c.json({ data: parsed });
    } catch (err) {
      console.error("[onboard/parse-cv] AI parsing error:", err);
      return c.json({ data: {} });
    }
  }
);

// ============= PUBLIC LINKEDIN REPORT (client-shareable) =============

router.get("/linkedin-report/:token", async (c) => {
  const token = c.req.param("token");
  const report = await prisma.linkedinReport.findUnique({
    where: { shareToken: token },
    include: {
      linkedinAudit: true,
      client: {
        select: {
          fullName: true,
          currentRole: true,
          targetRoles: true,
          linkedinUrl: true,
          assignedCsm: { select: { name: true, email: true } },
        },
      },
    },
  });

  if (!report) {
    return c.json({ error: { message: "Report not found", code: "NOT_FOUND" } }, 404);
  }

  let sections: unknown = {};
  try {
    sections = JSON.parse(report.sectionReasoning);
  } catch {
    sections = {};
  }

  const targetRoles = (() => {
    if (!report.client.targetRoles) return [];
    try {
      const arr = JSON.parse(report.client.targetRoles);
      return Array.isArray(arr) ? arr.filter(Boolean).map(String) : [];
    } catch {
      return [];
    }
  })();

  const keywordsAdded = (() => {
    if (!report.linkedinAudit.keywordsAdded) return [];
    try {
      const arr = JSON.parse(report.linkedinAudit.keywordsAdded);
      return Array.isArray(arr) ? arr.filter(Boolean).map(String) : [];
    } catch {
      return [];
    }
  })();

  return c.json({
    data: {
      clientName: report.client.fullName,
      clientCurrentRole: report.client.currentRole,
      targetRoles,
      profileUrl: report.linkedinAudit.profileUrl,
      overallScore: report.linkedinAudit.overallScore,
      executiveSummary: report.executiveSummary,
      sections,
      keywordStrategy: report.keywordStrategy,
      keywordsAdded,
      csmName: report.client.assignedCsm?.name ?? null,
      csmEmail: report.client.assignedCsm?.email ?? null,
      publishedAt: report.publishedAt.toISOString(),
    },
  });
});

router.post("/linkedin-report/:token/view", async (c) => {
  const token = c.req.param("token");
  const report = await prisma.linkedinReport.findUnique({
    where: { shareToken: token },
    select: { id: true },
  });
  if (!report) {
    return c.json({ error: { message: "Not found", code: "NOT_FOUND" } }, 404);
  }
  await prisma.linkedinReport.update({
    where: { id: report.id },
    data: { viewCount: { increment: 1 }, lastViewedAt: new Date() },
  });
  return c.json({ data: { ok: true } });
});

// ============= PUBLIC WEEKLY REPORT (client-shareable) =============

function parseJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter(Boolean).map(String) : [];
  } catch {
    return [];
  }
}

router.get("/weekly-report/:token", async (c) => {
  const token = c.req.param("token");
  const report = await prisma.weeklyReport.findUnique({
    where: { shareToken: token },
    include: {
      client: {
        select: {
          fullName: true,
          currentRole: true,
          assignedCsm: { select: { name: true, email: true } },
        },
      },
    },
  });

  if (!report) {
    return c.json({ error: { message: "Report not found", code: "NOT_FOUND" } }, 404);
  }

  return c.json({
    data: {
      clientName: report.client.fullName,
      clientCurrentRole: report.client.currentRole,
      weekStart: report.weekStart.toISOString(),
      weekEnd: report.weekEnd.toISOString(),
      outreachSent: report.outreachSent,
      replies: report.replies,
      jobsAdded: report.jobsAdded,
      followUps: report.followUps,
      interviews: report.interviews,
      linkedinDone: report.linkedinDone,
      summary: report.summary,
      highlights: parseJsonArray(report.highlights),
      nextWeek: parseJsonArray(report.nextWeek),
      csmName: report.client.assignedCsm?.name ?? null,
      csmEmail: report.client.assignedCsm?.email ?? null,
      publishedAt: report.publishedAt.toISOString(),
    },
  });
});

router.post("/weekly-report/:token/view", async (c) => {
  const token = c.req.param("token");
  const report = await prisma.weeklyReport.findUnique({
    where: { shareToken: token },
    select: { id: true },
  });
  if (!report) {
    return c.json({ error: { message: "Not found", code: "NOT_FOUND" } }, 404);
  }
  await prisma.weeklyReport.update({
    where: { id: report.id },
    data: { viewCount: { increment: 1 }, lastViewedAt: new Date() },
  });
  return c.json({ data: { ok: true } });
});

router.get("/clients/:slug", async (c) => {
  const slug = c.req.param("slug");
  const client = await prisma.client.findUnique({
    where: { publicSlug: slug },
    select: {
      id: true,
      fullName: true,
      currentRole: true,
      currentCompany: true,
      status: true,
      packageType: true,
      startDate: true,
      endDate: true,
      targetRoles: true,
      assignedCsm: { select: { name: true, image: true, email: true } },
    },
  });
  if (!client) {
    return c.json({ error: { message: "Not found", code: "NOT_FOUND" } }, 404);
  }

  const [outreaches, interviewsCount, cvVariants, linkedinAudits, csvJobs] = await Promise.all([
    prisma.outreach.findMany({
      where: { clientId: client.id, status: { in: ["sent", "replied"] } },
      orderBy: [{ sentAt: "desc" }, { createdAt: "desc" }],
      take: 200,
      select: {
        id: true,
        channel: true,
        targetName: true,
        targetTitle: true,
        targetCompany: true,
        targetEmail: true,
        subject: true,
        status: true,
        sentAt: true,
        repliedAt: true,
        followUpNumber: true,
        createdAt: true,
        jobMatch: {
          select: {
            id: true,
            jobTitle: true,
            company: true,
            location: true,
            jobUrl: true,
          },
        },
      },
    }),
    prisma.jobMatch.count({
      where: {
        clientId: client.id,
        status: { in: ["interviewing", "offer"] },
      },
    }),
    prisma.cvVariant.findMany({
      where: { clientId: client.id },
      orderBy: { atsScore: "desc" },
      select: {
        id: true,
        variantName: true,
        targetRole: true,
        atsScore: true,
        highlights: true,
      },
    }),
    prisma.linkedinAudit.findMany({
      where: { clientId: client.id },
      orderBy: { createdAt: "desc" },
      take: 1,
      select: {
        id: true,
        overallScore: true,
        newHeadline: true,
        improvements: true,
        createdAt: true,
      },
    }),
    prisma.jobMatch.findMany({
      where: { clientId: client.id, source: "csv_upload" },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        jobTitle: true,
        company: true,
        companyLogo: true,
        location: true,
        jobUrl: true,
        status: true,
        matchScore: true,
        createdAt: true,
        _count: {
          select: { outreaches: true },
        },
      },
    }),
  ]);

  const totalSent = outreaches.filter((o) => o.sentAt).length;
  const totalReplied = outreaches.filter((o) => o.repliedAt).length;
  const awaitingReply = outreaches.filter((o) => o.sentAt && !o.repliedAt).length;
  const replyRate = totalSent > 0 ? Math.round((totalReplied / totalSent) * 100) : 0;

  return c.json({
    data: {
      client: serialize(client),
      stats: {
        totalSent,
        totalReplied,
        awaitingReply,
        replyRate,
        interviewsCount,
        cvVariantsCount: cvVariants.length,
        latestLinkedinScore: linkedinAudits[0]?.overallScore ?? null,
      },
      outreaches: outreaches.map(serialize),
      cvVariants: cvVariants.map(serialize),
      linkedinAudit: linkedinAudits[0] ? serialize(linkedinAudits[0]) : null,
      csvJobs: csvJobs.map((j) => ({
        ...serialize(j),
        outreachSentCount: j._count.outreaches,
      })),
    },
  });
});

export { router as publicRouter };
