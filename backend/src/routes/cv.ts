import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { prisma } from "../prisma";
import { serialize } from "../lib/serialize";
import { requireAuth, type AppEnv } from "../lib/middleware";
import { AI_PARSE_MODEL, AI_PREMIUM_MODEL, chatCompletion, extractJson, isAiConfigured } from "../lib/openai";
import { GenerateCvVariantRequestSchema, ParseCvRequestSchema, type CvVariantAngle } from "../types";

const ANGLE_BRIEFS: Record<CvVariantAngle, { variantName: string; instructions: string }> = {
  leadership: {
    variantName: "Leadership-focused",
    instructions:
      "Position the candidate as a leader / people manager. Emphasize team size, scope, strategic decisions, cross-functional influence, P&L or roadmap ownership. Reword bullets to lead with leadership verbs (led, drove, orchestrated, scaled). Do NOT invent team sizes or scope -- use only what the CV states or strongly implies.",
  },
  ic_depth: {
    variantName: "IC technical depth",
    instructions:
      "Position the candidate as a strong individual contributor. Emphasize hands-on craft, technical depth, specific tools/systems shipped, measurable outputs. Lead bullets with execution verbs (built, shipped, optimized, architected). De-emphasize management language.",
  },
  generalist: {
    variantName: "Generalist / balanced",
    instructions:
      "Balanced positioning -- equal weight between execution and leadership. Highlight breadth across functions and adaptability. Useful for smaller-company roles and hybrid scopes.",
  },
  target_role: {
    variantName: "Target-role tuned",
    instructions:
      "Hyper-target the candidate's PRIMARY target role (the first in their target roles list). Mirror the exact keywords, frameworks, and outcomes typical for that role. Lead with the most role-relevant bullets. The summary should read as if written specifically for that role.",
  },
};

const router = new Hono<AppEnv>();

// Upload PDF and extract text, optionally parse with AI
router.post("/upload-and-parse", async (c) => {
  const body = await c.req.parseBody();
  const file = body["file"];
  const clientId = body["clientId"] as string | undefined;

  if (!file || !(file instanceof File)) {
    return c.json(
      { error: { message: "No file provided", code: "BAD_REQUEST" } },
      400
    );
  }

  const allowedTypes = ["application/pdf"];
  if (!allowedTypes.includes(file.type)) {
    return c.json(
      { error: { message: "Only PDF files are supported", code: "BAD_REQUEST" } },
      400
    );
  }

  let text: string;
  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    // Import the inner lib directly — pdf-parse/index.js has a bug that tries to read a test file on import
    const pdfParse = (await import("pdf-parse/lib/pdf-parse.js")).default;
    const pdf = await pdfParse(buffer);
    text = pdf.text;
  } catch (err) {
    console.error("[cv/upload-and-parse] PDF extraction error:", err);
    return c.json(
      { error: { message: "Failed to extract text from PDF. Try pasting the text manually.", code: "PARSE_ERROR" } },
      400
    );
  }

  if (text.trim().length < 30) {
    return c.json(
      {
        error: {
          message: "Could not extract enough text from PDF. Try pasting the text manually.",
          code: "PARSE_ERROR",
        },
      },
      400
    );
  }

  // If no OpenAI key, just return the raw text
  if (!isAiConfigured()) {
    return c.json({ data: { text, parsed: null } });
  }

  // AI parse the extracted text (same logic as /parse endpoint)
  const aiText = await chatCompletion({
    model: AI_PARSE_MODEL,
    maxTokens: 4000,
    system:
      "You are an expert resume parser. Extract structured data from CVs. Return ONLY valid JSON, no markdown fences.",
    prompt: `Parse this CV and return JSON with this exact shape:
{
  "fullName": string,
  "email": string,
  "phone": string,
  "location": string,
  "currentRole": string,
  "currentCompany": string,
  "yearsExperience": number,
  "summary": string (2-3 sentence professional summary),
  "skills": string[],
  "experience": [{ "company": string, "role": string, "duration": string, "bullets": string[] }],
  "education": [{ "institution": string, "degree": string, "year": string }]
}

CV:
${text}`,
  });

  const parsed = extractJson(aiText);

  // If clientId provided, save to client
  if (clientId) {
    await prisma.client.update({
      where: { id: clientId },
      data: {
        originalCvText: text,
        parsedCv: JSON.stringify(parsed),
      },
    });
  }

  return c.json({ data: { text, parsed } });
});

// Parse a CV into structured data
router.post("/parse", zValidator("json", ParseCvRequestSchema), async (c) => {
  const { cvText, clientId } = c.req.valid("json");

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

  const text = await chatCompletion({
    model: AI_PARSE_MODEL,
    maxTokens: 4000,
    system:
      "You are an expert resume parser. Extract structured data from CVs. Return ONLY valid JSON, no markdown fences.",
    prompt: `Parse this CV and return JSON with this exact shape:
{
  "fullName": string,
  "email": string,
  "phone": string,
  "location": string,
  "currentRole": string,
  "currentCompany": string,
  "yearsExperience": number,
  "summary": string (2-3 sentence professional summary),
  "skills": string[],
  "experience": [{ "company": string, "role": string, "duration": string, "bullets": string[] }],
  "education": [{ "institution": string, "degree": string, "year": string }]
}

CV:
${cvText}`,
  });

  const parsed = extractJson(text);

  if (clientId) {
    await prisma.client.update({
      where: { id: clientId },
      data: {
        originalCvText: cvText,
        parsedCv: JSON.stringify(parsed),
      },
    });
  }

  return c.json({ data: parsed });
});

// Auto-fill job preferences from parsed CV
router.post(
  "/fill-preferences",
  zValidator("json", z.object({ clientId: z.string() })),
  async (c) => {
    const { clientId } = c.req.valid("json");

    const client = await prisma.client.findUnique({ where: { id: clientId } });
    if (!client) {
      return c.json({ error: { message: "Client not found", code: "NOT_FOUND" } }, 404);
    }
    if (!client.parsedCv) {
      return c.json(
        { error: { message: "No parsed CV found. Upload and parse a CV first.", code: "NO_CV" } },
        400
      );
    }

    if (!isAiConfigured()) {
      return c.json(
        { error: { message: "ANTHROPIC_API_KEY not set", code: "MISSING_KEY" } },
        400
      );
    }

    const parsedCv = JSON.parse(client.parsedCv);

    const text = await chatCompletion({
      model: AI_PARSE_MODEL,
      maxTokens: 2000,
      prompt: `Given this parsed CV data, suggest job preferences for a job search. Return ONLY valid JSON, no markdown.

CV Data:
${JSON.stringify(parsedCv, null, 2)}

Current client info:
- Current role: ${client.currentRole ?? "unknown"}
- Current company: ${client.currentCompany ?? "unknown"}
- Years experience: ${client.yearsExperience ?? "unknown"}
- Location: ${client.location ?? "unknown"}

Return this exact JSON shape:
{
  "targetRoles": string[] (3-6 roles the person should target based on their experience, including their current role and logical next-step roles),
  "targetIndustries": string[] (2-4 industries based on their work history),
  "targetLocations": string[] (1-3 locations based on their current location),
  "skills": string[] (all skills from CV, plus any obvious ones from their experience),
  "seniority": "entry" | "mid" | "senior" | "staff" | "principal" (based on years of experience: 0-2=entry, 3-5=mid, 6-8=senior, 9-12=staff, 13+=principal),
  "blockedCompanies": string[] (current employer and most recent past employers - people usually don't want to apply where they already worked),
  "employmentType": ["full-time"] (default assumption),
  "workMode": "any" (default unless CV indicates remote preference)
}`,
    });

    const suggestions = extractJson(text) ?? {};

    return c.json({ data: suggestions });
  }
);

// Generate ONE ATS-optimized CV variant for a specific angle.
// CSM picks which angle to generate; variants accumulate over time.
router.post(
  "/generate",
  zValidator("json", GenerateCvVariantRequestSchema),
  async (c) => {
    const { clientId, angle } = c.req.valid("json");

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

    if (!client.originalCvText) {
      return c.json(
        { error: { message: "Upload CV first", code: "NO_CV" } },
        400
      );
    }

    const targetRoles = client.targetRoles ? JSON.parse(client.targetRoles) : [];
    const targetIndustries = client.targetIndustries
      ? JSON.parse(client.targetIndustries)
      : [];

    const brief = ANGLE_BRIEFS[angle];

    const text = await chatCompletion({
      model: AI_PREMIUM_MODEL,
      maxTokens: 6000,
      system: `You are an expert ATS resume writer. You ONLY work with facts from the candidate's original CV.

STRICT RULES:
1. NEVER fabricate, invent, or assume any achievements, metrics, skills, certifications, or experiences not present in the original CV.
2. You MAY rephrase, reorder, and optimize wording — but every fact must be traceable to the original CV.
3. If the CV mentions "improved efficiency", do NOT add a percentage unless the original CV states one.
4. Detect the candidate's profile type and adapt section names accordingly:
   - Tech/Engineering profiles: use "Technical Skills"
   - Management/Leadership profiles: use "Core Competencies"
   - Sales/Marketing profiles: use "Key Skills & Expertise"
   - Creative/Design profiles: use "Skills & Tools"
   - General/Other profiles: use "Professional Skills"
5. Only include sections for which the original CV has data.

Return ONLY valid JSON.`,
      prompt: `Generate ONE ATS-optimized CV variant for this candidate.

POSITIONING ANGLE: ${brief.variantName}
ANGLE INSTRUCTIONS: ${brief.instructions}

Candidate's original CV:
${client.originalCvText}

Target roles: ${targetRoles.join(", ") || "Not specified"}
Target industries: ${targetIndustries.join(", ") || "Not specified"}
Current role: ${client.currentRole ?? "N/A"}
Years experience: ${client.yearsExperience ?? "N/A"}

Return JSON in this exact shape:
{
  "variantName": "${brief.variantName}",
  "targetRole": "specific role this variant targets",
  "cvContent": "Full CV in clean markdown - include name header, contact, summary, experience with quantified bullets, skills, education",
  "structuredCv": {
    "fullName": "CANDIDATE NAME",
    "title": "Professional Title | Key Area | Core Competency",
    "contact": {
      "phone": "+91 ...",
      "email": "...",
      "linkedin": "linkedin.com/in/...",
      "location": "City, Country"
    },
    "summary": "2-3 sentence professional summary...",
    "skillSections": [
      {
        "sectionTitle": "Technical Skills or Core Competencies or Key Skills (adapt to profile type)",
        "skills": [
          { "category": "Category", "items": "Skill1, Skill2, Skill3" }
        ]
      }
    ],
    "experience": [
      {
        "role": "Job Title",
        "company": "Company Name",
        "location": "City",
        "startDate": "Mon YYYY",
        "endDate": "Present",
        "bullets": ["Achievement bullet from original CV, rephrased with action verb..."]
      }
    ],
    "education": [
      { "degree": "Degree", "institution": "University", "year": "YYYY" }
    ],
    "additionalSections": [
      { "title": "Certifications", "items": ["Cert Name (Issuer)"] }
    ]
  },
  "atsScore": number (0-100),
  "highlights": ["3-4 key strengths"]
}

CRITICAL:
- Include BOTH cvContent (markdown) AND structuredCv (JSON for PDF).
- "additionalSections" should ONLY contain sections with real data; omit if none exist.
- "skillSections[].sectionTitle" adapts to profile type.
- Every bullet, metric, and claim must come from the original CV. Do NOT invent numbers or achievements.

STRUCTURED CV SHAPE RULES (these MUST be followed exactly or the PDF will fail to render):
- "contact" is an object with optional string fields (phone, email, linkedin, location). NEVER a string.
- "skillSections[].skills[].items" is a COMMA-SEPARATED STRING like "Python, SQL, Airflow". NEVER an array.
- "experience[].bullets" is an ARRAY OF STRINGS. NEVER a single string. Each bullet is one string.
- "additionalSections[].items" is an ARRAY OF STRINGS. NEVER a single string.
- "experience", "education", "skillSections" are always arrays (use [] if empty, never null).`,
    });

    let parsed: {
      variantName?: string;
      targetRole?: string;
      cvContent?: string;
      structuredCv?: unknown;
      atsScore?: number;
      highlights?: unknown;
    };
    try {
      parsed = extractJson(text);
    } catch (err) {
      console.error(`[cv/generate] JSON parse failure for angle=${angle}:`, (err as Error).message);
      return c.json(
        {
          error: {
            message: "AI response could not be parsed. Try again.",
            code: "AI_PARSE_FAILED",
          },
        },
        502
      );
    }

    if (!parsed.cvContent || !parsed.variantName || !parsed.targetRole) {
      return c.json(
        {
          error: {
            message: "AI response was missing required CV fields. Try again.",
            code: "AI_INCOMPLETE",
          },
        },
        502
      );
    }

    // Replace any existing variant for this same angle so CSM can iterate
    // on a single positioning without piling up dupes. Other angles untouched.
    await prisma.cvVariant.deleteMany({
      where: { clientId, variantName: String(parsed.variantName) },
    });

    const created = await prisma.cvVariant.create({
      data: {
        clientId,
        variantName: String(parsed.variantName),
        targetRole: String(parsed.targetRole),
        cvContent: String(parsed.cvContent),
        structuredCv: parsed.structuredCv ? JSON.stringify(parsed.structuredCv) : null,
        atsScore: typeof parsed.atsScore === "number" ? parsed.atsScore : null,
        highlights: parsed.highlights ? JSON.stringify(parsed.highlights) : null,
      },
    });

    await prisma.activity.create({
      data: {
        clientId,
        csmId: c.get("user")!.id,
        type: "cv_generated",
        title: `Generated CV variant: ${parsed.variantName}`,
      },
    });

    return c.json({ data: serialize(created) });
  }
);

// List CV variants for a client
router.get("/", async (c) => {
  const clientId = c.req.query("clientId");
  if (!clientId) {
    return c.json({ error: { message: "clientId required", code: "BAD_REQUEST" } }, 400);
  }
  const variants = await prisma.cvVariant.findMany({
    where: { clientId },
    orderBy: { atsScore: "desc" },
  });
  return c.json({ data: variants.map(serialize) });
});

// Convert a variant's markdown to structured JSON for PDF rendering
router.post("/:id/structure", async (c) => {
  if (!isAiConfigured()) {
    return c.json(
      { error: { message: "ANTHROPIC_API_KEY not set", code: "MISSING_KEY" } },
      400
    );
  }

  const variant = await prisma.cvVariant.findUnique({
    where: { id: c.req.param("id") },
  });
  if (!variant) {
    return c.json({ error: { message: "Not found", code: "NOT_FOUND" } }, 404);
  }

  const text = await chatCompletion({
    model: AI_PARSE_MODEL,
    maxTokens: 4000,
    system: `You convert CV text into structured JSON. NEVER fabricate or invent data -- only extract what is present in the text. Detect the profile type and use an appropriate skills section title (e.g. "Technical Skills" for tech, "Core Competencies" for management, "Key Skills" for sales/marketing). Return ONLY valid JSON, no markdown fences.`,
    prompt: `Convert this CV into structured JSON.

CV text:
${variant.cvContent}

Return JSON in this exact shape:
{
  "fullName": "CANDIDATE NAME",
  "title": "Professional Title | Key Area | Core Competency",
  "contact": {
    "phone": "+91 ...",
    "email": "...",
    "linkedin": "linkedin.com/in/...",
    "location": "City, Country"
  },
  "summary": "Professional summary paragraph...",
  "skillSections": [
    {
      "sectionTitle": "Technical Skills or Core Competencies or Key Skills (adapt to profile type)",
      "skills": [
        { "category": "Category", "items": "Skill1, Skill2, Skill3" }
      ]
    }
  ],
  "experience": [
    {
      "role": "Job Title",
      "company": "Company Name",
      "location": "City",
      "startDate": "Mon YYYY",
      "endDate": "Present",
      "bullets": ["Achievement bullet..."]
    }
  ],
  "education": [
    { "degree": "Degree", "institution": "University", "year": "YYYY" }
  ],
  "additionalSections": [
    { "title": "Certifications", "items": ["Cert Name"] }
  ]
}

Extract ALL sections from the CV. Keep all quantified metrics and achievements intact. Only include "additionalSections" for sections that exist in the CV (certifications, awards, projects, languages, etc.). Omit it if none exist.`,
  });

  const structured = extractJson<Record<string, unknown>>(text);

  const updated = await prisma.cvVariant.update({
    where: { id: variant.id },
    data: { structuredCv: JSON.stringify(structured) },
  });

  return c.json({ data: serialize(updated) });
});

router.delete("/:id", async (c) => {
  await prisma.cvVariant.delete({ where: { id: c.req.param("id") } });
  return c.json({ data: { ok: true } });
});

export { router as cvRouter };
