import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { prisma } from "../prisma";
import { serialize } from "../lib/serialize";
import { requireAuth, type AppEnv } from "../lib/middleware";
import { AI_PREMIUM_MODEL, AI_REASONING_MODEL, chatCompletion, extractJson, isAiConfigured } from "../lib/openai";
import { CreateJobSchema, UpdateJobSchema, FindJobsRequestSchema } from "../types";
import { categorizeDM, getTemplate, renderTemplate, seniorityFromYears } from "../lib/templates";

const router = new Hono<AppEnv>();

// List jobs (optionally filter by client)
router.get("/", async (c) => {
  const clientId = c.req.query("clientId");
  const status = c.req.query("status");
  const jobs = await prisma.jobMatch.findMany({
    where: {
      ...(clientId ? { clientId } : {}),
      ...(status ? { status } : {}),
    },
    include: {
      client: { select: { id: true, fullName: true } },
      _count: { select: { outreaches: true } },
    },
    orderBy: [{ createdAt: "desc" }, { matchScore: "desc" }],
  });
  return c.json({
    data: jobs.map((j) => ({
      ...serialize(j),
      outreachCount: j._count.outreaches,
    })),
  });
});

router.get("/applied", async (c) => {
  const clientId = c.req.query("clientId");
  if (!clientId) {
    return c.json(
      { error: { message: "clientId is required", code: "BAD_REQUEST" } },
      400
    );
  }

  const jobs = await prisma.jobMatch.findMany({
    where: {
      clientId,
      status: { in: ["applied", "followed_up", "interviewing", "offer"] },
    },
    include: {
      _count: { select: { outreaches: true } },
    },
    orderBy: [{ updatedAt: "desc" }],
  });

  const jobIds = jobs.map((j) => j.id);
  const latestOutreaches = jobIds.length > 0 ? await prisma.outreach.findMany({
    where: {
      jobMatchId: { in: jobIds },
      status: "sent",
    },
    orderBy: { sentAt: "desc" },
    select: {
      jobMatchId: true,
      sentAt: true,
      targetName: true,
      targetCompany: true,
    },
  }) : [];

  const outreachMap = new Map<string, typeof latestOutreaches[0]>();
  for (const o of latestOutreaches) {
    if (o.jobMatchId && !outreachMap.has(o.jobMatchId)) {
      outreachMap.set(o.jobMatchId, o);
    }
  }

  return c.json({
    data: jobs.map((j) => {
      const lastOutreach = outreachMap.get(j.id);
      return {
        ...serialize(j),
        outreachCount: j._count.outreaches,
        lastOutreachSentAt: lastOutreach?.sentAt ?? null,
        lastOutreachTarget: lastOutreach?.targetName ?? null,
      };
    }),
  });
});

router.get("/:id", async (c) => {
  const job = await prisma.jobMatch.findUnique({
    where: { id: c.req.param("id") },
    include: { client: { select: { id: true, fullName: true } } },
  });
  if (!job) return c.json({ error: { message: "Not found", code: "NOT_FOUND" } }, 404);
  return c.json({ data: serialize(job) });
});

router.post("/", zValidator("json", CreateJobSchema), async (c) => {
  const data = c.req.valid("json");
  const job = await prisma.jobMatch.create({ data });
  await prisma.activity.create({
    data: {
      clientId: data.clientId,
      csmId: c.get("user")!.id,
      type: "job_added",
      title: `Job added: ${data.jobTitle} at ${data.company}`,
    },
  });
  return c.json({ data: serialize(job) });
});

router.patch("/:id", zValidator("json", UpdateJobSchema), async (c) => {
  const id = c.req.param("id");
  const body = c.req.valid("json");
  const { decisionMakers, ...rest } = body;
  const job = await prisma.jobMatch.update({
    where: { id },
    data: {
      ...rest,
      ...(decisionMakers !== undefined
        ? { decisionMakers: JSON.stringify(decisionMakers) }
        : {}),
    },
  });
  return c.json({ data: serialize(job) });
});

router.delete("/:id", async (c) => {
  await prisma.jobMatch.delete({ where: { id: c.req.param("id") } });
  return c.json({ data: { ok: true } });
});

// AI: Find matching jobs for a client (simulates Apify intelligence layer)
router.post("/find", zValidator("json", FindJobsRequestSchema), async (c) => {
  const { clientId, count } = c.req.valid("json");

  if (!isAiConfigured()) {
    return c.json(
      {
        error: {
          message: "ANTHROPIC_API_KEY not set. Add it via ENV tab to enable AI features.",
          code: "MISSING_KEY",
        },
      },
      400
    );
  }

  const client = await prisma.client.findUnique({ where: { id: clientId } });
  if (!client) {
    return c.json({ error: { message: "Client not found", code: "NOT_FOUND" } }, 404);
  }

  const targetRoles = client.targetRoles ? JSON.parse(client.targetRoles) : [];
  const targetIndustries = client.targetIndustries
    ? JSON.parse(client.targetIndustries)
    : [];
  const targetLocations = client.targetLocations
    ? JSON.parse(client.targetLocations)
    : [];
  const targetCompanies = client.targetCompanies
    ? JSON.parse(client.targetCompanies)
    : [];

  const text = await chatCompletion({
    model: AI_REASONING_MODEL,
    maxTokens: 8000,
    system:
      "You are a job matching AI for an Indian premium job hunt service. You generate realistic, current job openings that would be sourced from LinkedIn, Naukri, and Apify scrapers, matched precisely to a candidate's profile. Return ONLY valid JSON.",
    prompt: `Generate ${count} highly relevant, realistic job openings for this candidate based on Indian job market trends as of 2026.

Candidate:
- Current role: ${client.currentRole ?? "N/A"}
- Company: ${client.currentCompany ?? "N/A"}
- Years exp: ${client.yearsExperience ?? "N/A"}
- Location: ${client.location ?? "N/A"}
- Target roles: ${targetRoles.join(", ") || "N/A"}
- Target industries: ${targetIndustries.join(", ") || "N/A"}
- Target locations: ${targetLocations.join(", ") || "N/A"}
- Target companies: ${targetCompanies.join(", ") || "Any"}
- Work mode: ${client.workMode ?? "N/A"}
- Salary range: ${client.minSalaryLpa ?? "?"}-${client.maxSalaryLpa ?? "?"} LPA

Return JSON:
{
  "jobs": [
    {
      "jobTitle": string,
      "company": string (use real Indian / global companies hiring in India),
      "location": string,
      "salaryRange": string (e.g. "25-40 LPA"),
      "source": "linkedin" | "naukri" | "apify_serp" | "wellfound",
      "jobDescription": string (2-3 sentence realistic JD),
      "matchScore": number (60-98, based on fit),
      "matchReason": string (1-2 sentences why it matches),
      "decisionMakers": [
        {
          "name": string,
          "title": string (e.g. "Sr. Talent Acquisition Partner", "VP Engineering", "Hiring Manager"),
          "email": string (format: firstname.lastname@company.com),
          "linkedin": string (linkedin.com/in/...),
          "confidence": number (60-95)
        }
      ] (2-3 decision makers per job),
      "emailSubject": string (compelling, personalized),
      "emailBody": string (warm, professional outreach email mentioning specific role + candidate strengths, India-style polite tone, 4-6 short paragraphs, ends with clear ask)
    }
  ]
}

Make the ${count} jobs diverse across companies. Decision makers must be plausible (mix of TA, hiring managers, dept heads). Email body should reference the actual role and company specifically.`,
  });

  const parsed = extractJson<{ jobs: any[] }>(text);

  const created = await Promise.all(
    parsed.jobs.map((j) =>
      prisma.jobMatch.create({
        data: {
          clientId,
          jobTitle: String(j.jobTitle),
          company: String(j.company),
          location: j.location ? String(j.location) : null,
          salaryRange: j.salaryRange ? String(j.salaryRange) : null,
          source: j.source ? String(j.source) : "apify",
          jobDescription: j.jobDescription ? String(j.jobDescription) : null,
          matchScore: typeof j.matchScore === "number" ? j.matchScore : null,
          matchReason: j.matchReason ? String(j.matchReason) : null,
          decisionMakers: j.decisionMakers ? JSON.stringify(j.decisionMakers) : null,
          emailSubject: j.emailSubject ? String(j.emailSubject) : null,
          emailBody: j.emailBody ? String(j.emailBody) : null,
        },
      })
    )
  );

  await prisma.activity.create({
    data: {
      clientId,
      csmId: c.get("user")!.id,
      type: "jobs_found",
      title: `Found ${created.length} matched jobs`,
      description: `AI matched ${created.length} jobs with decision-maker contacts and personalized emails.`,
    },
  });

  return c.json({ data: created.map(serialize) });
});

// AI: Regenerate decision makers + email for a specific job
router.post("/:id/regenerate-email", async (c) => {
  if (!isAiConfigured()) {
    return c.json(
      {
        error: {
          message: "ANTHROPIC_API_KEY not set. Add it via ENV tab to enable AI features.",
          code: "MISSING_KEY",
        },
      },
      400
    );
  }

  const id = c.req.param("id");
  const job = await prisma.jobMatch.findUnique({
    where: { id },
    include: { client: true },
  });
  if (!job) return c.json({ error: { message: "Not found", code: "NOT_FOUND" } }, 404);

  // Put role + candidate context in `system` so it can be cached across calls.
  // A CSM that regenerates and then generates per-DM variants for the same job
  // reuses this prefix — cache_control lets the second+ call skip its cost.
  const text = await chatCompletion({
    model: AI_PREMIUM_MODEL,
    maxTokens: 2000,
    cacheSystem: true,
    system: `You write compelling, warm, hyper-personalized outbound emails from job seekers to hiring managers in India. Return ONLY valid JSON in the shape { "subject": string, "body": string }.

Body rules: 4-6 short paragraphs, India-style polite warmth, mention the specific company and role, hook with a relevant accomplishment, end with a clear soft ask.

Job context:
- Role: ${job.jobTitle} at ${job.company}
- Job description: ${job.jobDescription ?? ""}

Candidate context:
- Name: ${job.client.fullName}
- Current role: ${job.client.currentRole ?? "professional"} at ${job.client.currentCompany ?? "N/A"}
- Years of experience: ${job.client.yearsExperience ?? "N/A"}`,
    prompt: `Write a fresh personalized outreach email for the role above, addressed to a hiring manager at ${job.company}.`,
  });

  const parsed = extractJson<{ subject: string; body: string }>(text);

  const updated = await prisma.jobMatch.update({
    where: { id },
    data: { emailSubject: parsed.subject, emailBody: parsed.body },
  });
  return c.json({ data: serialize(updated) });
});

// AI: Generate a personalized outreach email for a SPECIFIC decision maker
router.post(
  "/:id/generate-email-for-dm",
  zValidator("json", z.object({ dmIndex: z.number().int().min(0) })),
  async (c) => {
    if (!isAiConfigured()) {
      return c.json(
        {
          error: {
            message: "AI not configured. Add ANTHROPIC_API_KEY via ENV tab.",
            code: "MISSING_KEY",
          },
        },
        400
      );
    }

    const id = c.req.param("id");
    const { dmIndex } = c.req.valid("json");

    const job = await prisma.jobMatch.findUnique({
      where: { id },
      include: { client: true },
    });
    if (!job) return c.json({ error: { message: "Not found", code: "NOT_FOUND" } }, 404);

    let dms: Array<{ name: string; title: string; email?: string; linkedin?: string }> = [];
    try {
      dms = JSON.parse(job.decisionMakers ?? "[]");
    } catch {
      dms = [];
    }
    const dm = dms[dmIndex];
    if (!dm) {
      return c.json({ error: { message: "Decision maker not found", code: "DM_NOT_FOUND" } }, 404);
    }

    // Same job+candidate context as /regenerate-email; mark cacheable so
    // CSM workflows that generate variants for 2-3 DMs on the same job hit
    // the cache on calls 2+.
    const text = await chatCompletion({
      model: AI_PREMIUM_MODEL,
      maxTokens: 1500,
      cacheSystem: true,
      system: `You write compelling, warm, hyper-personalized outbound emails from job seekers to specific hiring contacts in India. Return ONLY valid JSON in the shape { "subject": string, "body": string }.

Body rules: 4-6 short paragraphs, India-style polite warmth, address the recipient by first name, mention the specific role and company, end with a clear soft ask.

Hook rules by recipient role: if recruiter/HR, focus on fit & availability; if hiring manager, focus on impact & relevant accomplishments; if senior leadership, focus on vision & track-record alignment.

Job context:
- Role: ${job.jobTitle} at ${job.company}
- Job description: ${job.jobDescription ?? ""}

Candidate context:
- Name: ${job.client.fullName}
- Current role: ${job.client.currentRole ?? "professional"} at ${job.client.currentCompany ?? "N/A"}
- Years of experience: ${job.client.yearsExperience ?? "N/A"}`,
      prompt: `Write the email to ${dm.name} (${dm.title}). Address them as ${dm.name.split(" ")[0]}.`,
    });

    const parsed = extractJson<{ subject: string; body: string }>(text);

    const updated = await prisma.jobMatch.update({
      where: { id },
      data: { emailSubject: parsed.subject, emailBody: parsed.body },
    });
    return c.json({ data: serialize(updated) });
  }
);

// Apply a template to draft an email for a specific DM. ZERO AI cost — the
// hot path that replaces /generate-email-for-dm for routine cases. Resolves
// the template by either an explicit templateId or by auto-classifying the
// DM's title via categorizeDM().
router.post(
  "/:id/apply-dm-template",
  zValidator(
    "json",
    z.object({
      dmIndex: z.number().int().min(0),
      templateId: z.string().optional(),
    })
  ),
  async (c) => {
    const id = c.req.param("id");
    const { dmIndex, templateId } = c.req.valid("json");

    const job = await prisma.jobMatch.findUnique({
      where: { id },
      include: { client: true },
    });
    if (!job) return c.json({ error: { message: "Not found", code: "NOT_FOUND" } }, 404);

    let dms: Array<{ name: string; title: string; email?: string; linkedin?: string }> = [];
    try {
      dms = JSON.parse(job.decisionMakers ?? "[]");
    } catch {
      dms = [];
    }
    const dm = dms[dmIndex];
    if (!dm) {
      return c.json({ error: { message: "Decision maker not found", code: "DM_NOT_FOUND" } }, 404);
    }

    const dmCategory = categorizeDM(dm.title);

    // Resolve template: explicit ID wins, otherwise auto-categorize.
    let template: { subjectTemplate: string; bodyTemplate: string } | null = null;
    let usedTemplateId: string | null = null;
    if (templateId) {
      const explicit = await prisma.emailTemplate.findUnique({ where: { id: templateId } });
      if (explicit && explicit.kind === "dm_variant") {
        template = { subjectTemplate: explicit.subjectTemplate, bodyTemplate: explicit.bodyTemplate };
        usedTemplateId = explicit.id;
      } else {
        return c.json({ error: { message: "Template not found or wrong kind", code: "TEMPLATE_INVALID" } }, 400);
      }
    } else {
      template = await getTemplate({
        kind: "dm_variant",
        dmCategory,
        clientId: job.clientId,
        seniorityBand: seniorityFromYears(job.client.yearsExperience),
      });
    }

    if (!template) {
      return c.json(
        { error: { message: `No dm_variant template available (category=${dmCategory})`, code: "NO_TEMPLATE" } },
        404
      );
    }

    const candidateFirst = job.client.fullName.split(/\s+/)[0] ?? job.client.fullName;
    const targetFirst = dm.name.split(/\s+/)[0] ?? dm.name;
    const slots: Record<string, string | null | undefined> = {
      candidate_name: job.client.fullName,
      candidate_first_name: candidateFirst,
      candidate_role: job.client.currentRole ?? "professional",
      target_name: dm.name,
      target_first_name: targetFirst,
      target_title: dm.title ?? "",
      target_company: job.company,
      job_title: job.jobTitle,
      original_subject: "",
    };

    const updated = await prisma.jobMatch.update({
      where: { id },
      data: {
        emailSubject: renderTemplate(template.subjectTemplate, slots),
        emailBody: renderTemplate(template.bodyTemplate, slots),
      },
    });

    return c.json({
      data: serialize(updated),
      meta: { dmCategory, templateId: usedTemplateId, source: "template" },
    });
  }
);

export { router as jobsRouter };
