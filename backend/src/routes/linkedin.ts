import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { randomBytes } from "crypto";
import { prisma } from "../prisma";
import { serialize } from "../lib/serialize";
import { type AppEnv } from "../lib/middleware";
import {
  AI_PREMIUM_MODEL,
  AI_REASONING_MODEL,
  chatCompletion,
  extractJson,
  isAiConfigured,
} from "../lib/openai";
import { CreateLinkedinAuditSchema, ScrapeLinkedinProfileSchema } from "../types";
import {
  ApifyApprovalRequiredError,
  isApifyConfigured,
  scrapeLinkedinProfile,
  type ScrapedLinkedinProfile,
} from "../lib/apify";

const router = new Hono<AppEnv>();

// Strip em dashes from any LLM-generated text. The user explicitly forbids them
// in client-facing reports.
function stripEmDashes(s: string): string {
  // U+2014 em dash, U+2013 en dash, " -- " ASCII variant.
  return s
    .replace(/\u2014/g, ", ")
    .replace(/\u2013/g, ", ")
    .replace(/ -- /g, ", ");
}

function deepStripEmDashes<T>(value: T): T {
  if (typeof value === "string") return stripEmDashes(value) as unknown as T;
  if (Array.isArray(value)) return value.map((v) => deepStripEmDashes(v)) as unknown as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = deepStripEmDashes(v);
    return out as T;
  }
  return value;
}

function seniorityBand(years: number | null | undefined): {
  band: string;
  guidance: string;
} {
  const y = years ?? 0;
  if (y < 3)
    return {
      band: "Early career (0-3 yrs)",
      guidance:
        "Emphasize learning velocity, hands-on technologies, specific projects shipped, measurable outcomes from internships or first roles. Use action verbs (built, shipped, automated). Avoid hollow soft-skill claims.",
    };
  if (y < 7)
    return {
      band: "Mid-level (3-7 yrs)",
      guidance:
        "Show ownership scope (systems owned, team size influenced), increasing technical depth, and one or two clear specializations. Quantify business impact (revenue, latency, cost, retention). Position the candidate as someone who already operates one level above their current title.",
    };
  if (y < 12)
    return {
      band: "Senior (7-12 yrs)",
      guidance:
        "Lead with technical leadership, cross-team impact, architectural decisions, and mentorship. Replace task lists with outcome narratives. Highlight scale (users, throughput, dollars). Avoid junior-coded phrases like 'eager to learn' or 'team player'.",
    };
  return {
    band: "Staff / Principal / Executive (12+ yrs)",
    guidance:
      "Lead with strategic outcomes, organizational impact, and technical vision. Reference scope across multiple teams or business units. Include external signals (talks, patents, OSS, industry recognition) where applicable. Avoid bullet-point resumes in About; write executive narrative.",
  };
}

router.get("/", async (c) => {
  const clientId = c.req.query("clientId");
  if (!clientId) {
    return c.json({ error: { message: "clientId required", code: "BAD_REQUEST" } }, 400);
  }
  const audits = await prisma.linkedinAudit.findMany({
    where: { clientId },
    orderBy: { createdAt: "desc" },
  });
  return c.json({ data: audits.map(serialize) });
});

router.get("/:id", async (c) => {
  const audit = await prisma.linkedinAudit.findUnique({
    where: { id: c.req.param("id") },
  });
  if (!audit) return c.json({ error: { message: "Not found", code: "NOT_FOUND" } }, 404);
  return c.json({ data: serialize(audit) });
});

// Live-scrape the LinkedIn profile via Apify. Caches the snapshot on the latest
// in-progress audit row so /generate can use it without re-scraping.
router.post("/scrape", zValidator("json", ScrapeLinkedinProfileSchema), async (c) => {
  if (!isApifyConfigured()) {
    return c.json(
      {
        error: {
          message: "APIFY_API_KEY not set. Add it via the ENV tab to enable LinkedIn profile scraping.",
          code: "MISSING_KEY",
        },
      },
      400
    );
  }

  const { clientId, profileUrl } = c.req.valid("json");
  const client = await prisma.client.findUnique({ where: { id: clientId } });
  if (!client) {
    return c.json({ error: { message: "Client not found", code: "NOT_FOUND" } }, 404);
  }

  let profile: ScrapedLinkedinProfile;
  try {
    profile = await scrapeLinkedinProfile(profileUrl);
  } catch (err) {
    if (err instanceof ApifyApprovalRequiredError) {
      return c.json(
        {
          error: {
            message: `One-time setup needed: open Apify console, click Approve for actor "${err.actorId}", then retry.`,
            code: "APIFY_APPROVAL_REQUIRED",
            approvalUrl: err.approvalUrl,
            actorId: err.actorId,
          },
        },
        400
      );
    }
    return c.json(
      {
        error: {
          message: `Scrape failed: ${(err as Error).message}. The profile may be private or the URL is wrong — you can still paste headline/about manually below.`,
          code: "SCRAPE_FAILED",
        },
      },
      502
    );
  }

  return c.json({ data: profile });
});

// Generate LinkedIn rebuild via AI
router.post("/generate", zValidator("json", CreateLinkedinAuditSchema), async (c) => {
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

  const { clientId, profileUrl, currentHeadline, currentAbout, useScrapedProfile } = c.req.valid("json");
  const client = await prisma.client.findUnique({ where: { id: clientId } });
  if (!client) {
    return c.json({ error: { message: "Client not found", code: "NOT_FOUND" } }, 404);
  }

  const targetRoles = client.targetRoles ? JSON.parse(client.targetRoles) : [];
  const targetIndustries = client.targetIndustries
    ? JSON.parse(client.targetIndustries)
    : [];

  // If the caller asked to use a live scrape, pull it fresh now so the audit
  // analyses the *current* profile, not stale state.
  let scraped: ScrapedLinkedinProfile | null = null;
  let scrapeError: string | null = null;
  if (useScrapedProfile && isApifyConfigured()) {
    try {
      scraped = await scrapeLinkedinProfile(profileUrl);
    } catch (err) {
      scrapeError = (err as Error).message;
    }
  }

  // Build the "what is on the profile right now" section.
  // Priority: scraped data > manually pasted fields > nothing.
  const realHeadline = scraped?.headline ?? currentHeadline ?? null;
  const realAbout = scraped?.about ?? currentAbout ?? null;

  const experienceBlock = scraped?.experiences?.length
    ? scraped.experiences
        .slice(0, 6)
        .map((e, i) => {
          const lines = [
            `${i + 1}. ${e.title}${e.company ? ` @ ${e.company}` : ""}${e.duration ? ` (${e.duration})` : ""}`,
          ];
          if (e.description) lines.push(`   ${e.description.replace(/\n/g, "\n   ").slice(0, 600)}`);
          return lines.join("\n");
        })
        .join("\n")
    : "(no experience data — auditing from candidate metadata only)";

  const educationBlock = scraped?.education?.length
    ? scraped.education
        .slice(0, 4)
        .map((e) => `- ${e.school}${e.degree ? `, ${e.degree}` : ""}${e.field ? ` (${e.field})` : ""}`)
        .join("\n")
    : "(none)";

  const skillsBlock = scraped?.skills?.length
    ? scraped.skills.slice(0, 30).join(", ")
    : "(none listed on profile)";

  const sourceLabel = scraped
    ? "LIVE SCRAPE (current profile state)"
    : currentHeadline || currentAbout
      ? "MANUAL PASTE (user-typed)"
      : "URL ONLY — no profile content available";

  const text = await chatCompletion({
    model: AI_REASONING_MODEL,
    maxTokens: 4000,
    system:
      "You are a world-class LinkedIn profile strategist who has rebuilt 1000+ profiles for senior professionals targeting Indian and global tech opportunities. You critique the candidate's ACTUAL current profile content and produce specific rewrites of THEIR text — never generic templates. Return ONLY valid JSON.",
    prompt: `Audit & rebuild this LinkedIn profile.

Source of profile data: ${sourceLabel}
Profile URL: ${profileUrl}

=== CURRENT PROFILE (what's on LinkedIn right now) ===
Headline: ${realHeadline ?? "(blank)"}

About:
${realAbout ?? "(blank)"}

Experience:
${experienceBlock}

Education:
${educationBlock}

Skills listed: ${skillsBlock}

=== CANDIDATE CONTEXT (from our CRM) ===
- Name: ${client.fullName}
- Current role: ${client.currentRole ?? "N/A"} at ${client.currentCompany ?? "N/A"}
- Years exp: ${client.yearsExperience ?? "N/A"}
- Target roles: ${targetRoles.join(", ") || "N/A"}
- Target industries: ${targetIndustries.join(", ") || "N/A"}

=== TASK ===
Score the CURRENT profile honestly (overallScore). Then rewrite each section so it positions THIS candidate for THEIR target roles. The "improvements" array must reference SPECIFIC things you changed from their current text (e.g., "Replaced vague 'passionate about tech' opener with quantified hook citing the 40% latency reduction from their Acme role"). If a section was blank, say so explicitly in improvements.

Return JSON:
{
  "overallScore": number (0-100, score of CURRENT profile),
  "newHeadline": string (compelling 220-char headline with target role keywords),
  "newAbout": string (markdown, 4-6 paragraphs, first-person, hook + story + skills + CTA),
  "newExperience": string (markdown bullets rewritten with metrics + impact, ATS keywords),
  "keywordsAdded": string[] (10-15 target keywords now included that were missing),
  "improvements": string[] (8-12 SPECIFIC changes referencing the current text — not generic advice)
}`,
  });
  const parsed = extractJson<{
    overallScore: number;
    newHeadline: string;
    newAbout: string;
    newExperience: string;
    keywordsAdded: string[];
    improvements: string[];
  }>(text);

  const audit = await prisma.linkedinAudit.create({
    data: {
      clientId,
      profileUrl,
      currentHeadline: realHeadline,
      currentAbout: realAbout,
      scrapedProfile: scraped ? JSON.stringify(scraped) : null,
      scrapedAt: scraped ? new Date() : null,
      overallScore: parsed.overallScore,
      newHeadline: parsed.newHeadline,
      newAbout: parsed.newAbout,
      newExperience: parsed.newExperience,
      keywordsAdded: JSON.stringify(parsed.keywordsAdded),
      improvements: JSON.stringify(parsed.improvements),
    },
  });

  await prisma.activity.create({
    data: {
      clientId,
      csmId: c.get("user")!.id,
      type: "linkedin_audit",
      title: `LinkedIn rebuild ready (score: ${parsed.overallScore}${scraped ? ", live profile" : ""})`,
    },
  });

  return c.json({
    data: serialize(audit),
    meta: scrapeError ? { scrapeError } : undefined,
  });
});

// Publish a client-facing report from an existing audit. Uses Claude Opus to
// expand the audit into a narrative deliverable, then stores it under a public
// share token (served via /api/public/linkedin-report/:token).
router.post("/:auditId/publish", async (c) => {
  if (!isAiConfigured()) {
    return c.json(
      { error: { message: "ANTHROPIC_API_KEY not set.", code: "MISSING_KEY" } },
      400
    );
  }

  const auditId = c.req.param("auditId");
  const audit = await prisma.linkedinAudit.findUnique({
    where: { id: auditId },
    include: { client: true },
  });
  if (!audit) {
    return c.json({ error: { message: "Audit not found", code: "NOT_FOUND" } }, 404);
  }

  const client = audit.client;
  const targetRoles: string[] = client.targetRoles ? JSON.parse(client.targetRoles) : [];
  const targetIndustries: string[] = client.targetIndustries
    ? JSON.parse(client.targetIndustries)
    : [];
  const auditKeywords: string[] = audit.keywordsAdded ? JSON.parse(audit.keywordsAdded) : [];

  const seniority = seniorityBand(client.yearsExperience);

  let text: string;
  try {
    text = await chatCompletion({
    model: AI_PREMIUM_MODEL,
    maxTokens: 4500,
    temperature: 0.4,
    system: `You are a senior LinkedIn profile strategist writing a client-facing report on behalf of RecruitOps, a premium career-CSM service.

ABSOLUTE WRITING RULES:
1. NEVER use em dashes (—) or en dashes (–) anywhere. Use commas, colons, periods, or restructure the sentence instead. This rule is non-negotiable.
2. Never use the word "passionate", "results-driven", "team player", "guru", "ninja", "rockstar", or "synergy".
3. Write in clear, confident, second-person ("you", "your") when speaking to the candidate.
4. Quantify whenever possible. Vague claims weaken the report.
5. Reference the candidate's ACTUAL current text when critiquing. Never give generic advice.

LINKEDIN BEST PRACTICES TO APPLY (calibrate to seniority):
- Headline (220 chars): role + specialization + measurable value + one or two industry keywords. Not a job title alone.
- About: open with a one-sentence hook that names a concrete win. Then a story paragraph showing trajectory. Then specific proof (numbers, scope). Close with a clear CTA telling recruiters what to reach out for.
- Experience: lead each bullet with an action verb and an outcome. Quantify with numbers, percentages, or dollar/rupee figures. Mention scope (team size, users, throughput).
- Recruiters search by keywords. Spell out role-specific terminology the candidate's target roles use.

Return ONLY valid JSON. No prose outside JSON. No code fences.`,
    prompt: `Write a client-facing LinkedIn report for this candidate.

=== CANDIDATE ===
Name: ${client.fullName}
Current role: ${client.currentRole ?? "N/A"} at ${client.currentCompany ?? "N/A"}
Years of experience: ${client.yearsExperience ?? "N/A"} (Seniority band: ${seniority.band})
Target roles: ${targetRoles.join(", ") || "N/A"}
Target industries: ${targetIndustries.join(", ") || "N/A"}
Location: ${client.location ?? "N/A"}

Seniority-specific guidance for this report: ${seniority.guidance}

=== CURRENT PROFILE (what is on LinkedIn today) ===
Current Headline: ${audit.currentHeadline ?? "(blank)"}

Current About:
${audit.currentAbout ?? "(blank)"}

=== PROPOSED REWRITES (from prior audit, you may refine wording but keep substance) ===
New Headline: ${audit.newHeadline ?? "(not generated)"}

New About:
${audit.newAbout ?? "(not generated)"}

New Experience bullets:
${audit.newExperience ?? "(not generated)"}

Overall current-profile score: ${audit.overallScore ?? "(not scored)"} / 100
Keywords being added: ${auditKeywords.join(", ") || "(none)"}

=== TASK ===
Produce a JSON object with these exact fields:

{
  "executiveSummary": "3 to 5 sentences. Speak directly to the candidate. Open with the single most important reason their profile underperforms for their target roles. End with the outcome they will see after applying the recommendations. Confident, specific, never generic.",

  "sections": {
    "headline": {
      "current": "(quote their current headline verbatim, or '(blank)' if empty)",
      "whyHurting": "2 to 3 sentences. Reference the EXACT words or omissions in their current headline that hurt them. Tie it to recruiter search behavior or target role expectations.",
      "recommended": "Their new headline. Refine the proposed rewrite if you can sharpen it. 220 chars max. Must include target-role keywords.",
      "whyWorks": "2 to 3 sentences. Name the specific keywords added, the value claim made, and the recruiter-search behavior it captures."
    },
    "about": {
      "current": "(short paraphrase of what their About says, or '(blank)' if empty)",
      "whyHurting": "3 to 4 sentences. Reference what is missing, what is filler, and how the structure fails. Be specific to their text.",
      "recommended": "The full rewritten About section, in their voice, first-person. 4 to 6 short paragraphs. Hook, story, proof, CTA. Quantified. Calibrated to their seniority band.",
      "whyWorks": "3 to 4 sentences. Name the structural moves (hook placement, proof points, CTA) and how each one converts a recruiter who is scanning."
    },
    "experience": {
      "current": "1 to 2 sentences summarizing what is weak about their current experience entries based on what you can infer.",
      "whyHurting": "2 to 3 sentences. Most LinkedIn experience sections are task lists. Explain what is missing for THIS candidate's target roles.",
      "recommended": "The rewritten experience for their current role. Markdown bullets, each one starting with an action verb, ending with a measurable outcome. 4 to 6 bullets.",
      "whyWorks": "2 to 3 sentences. Explain the action-verb pattern, the quantification choices, and how this maps to target-role JD language."
    }
  },

  "keywordStrategy": "A single paragraph, 4 to 6 sentences. Explain the keyword strategy. Name the specific terms that were added, why each one matters for their target roles, and how recruiters will surface this profile in search after the rewrites are applied."
}`,
    });
  } catch (err) {
    console.error("[linkedin/publish] AI call failed:", err);
    return c.json(
      {
        error: {
          message: `Opus call failed: ${(err as Error).message}`,
          code: "AI_ERROR",
        },
      },
      502
    );
  }

  let parsed: {
    executiveSummary: string;
    sections: {
      headline: { current: string; whyHurting: string; recommended: string; whyWorks: string };
      about: { current: string; whyHurting: string; recommended: string; whyWorks: string };
      experience: { current: string; whyHurting: string; recommended: string; whyWorks: string };
    };
    keywordStrategy: string;
  };
  try {
    parsed = extractJson(text);
  } catch (err) {
    console.error(
      "[linkedin/publish] JSON parse failed. Raw model output (first 800 chars):",
      text.slice(0, 800)
    );
    return c.json(
      {
        error: {
          message: `Could not parse AI response. Retry usually fixes this. (${(err as Error).message})`,
          code: "AI_PARSE_ERROR",
        },
      },
      502
    );
  }

  if (
    !parsed?.sections?.headline?.recommended ||
    !parsed?.sections?.about?.recommended ||
    !parsed?.sections?.experience?.recommended ||
    !parsed?.executiveSummary
  ) {
    console.error(
      "[linkedin/publish] AI returned incomplete shape:",
      JSON.stringify(parsed).slice(0, 600)
    );
    return c.json(
      {
        error: {
          message: "AI returned an incomplete report. Please retry.",
          code: "AI_INCOMPLETE",
        },
      },
      502
    );
  }

  const cleaned = deepStripEmDashes(parsed);

  // Generate URL-safe random share token.
  const shareToken = randomBytes(18).toString("base64url");

  try {
    const report = await prisma.linkedinReport.create({
      data: {
        linkedinAuditId: audit.id,
        clientId: client.id,
        shareToken,
        executiveSummary: cleaned.executiveSummary,
        sectionReasoning: JSON.stringify(cleaned.sections),
        keywordStrategy: cleaned.keywordStrategy,
      },
    });

    // Mark the audit as shared.
    await prisma.linkedinAudit.update({
      where: { id: audit.id },
      data: { status: "shared_with_client" },
    });

    const user = c.get("user");
    if (user) {
      await prisma.activity.create({
        data: {
          clientId: client.id,
          csmId: user.id,
          type: "linkedin_audit",
          title: `Published LinkedIn report for ${client.fullName}`,
        },
      });
    }

    return c.json({ data: serialize(report) });
  } catch (err) {
    console.error("[linkedin/publish] DB write failed:", err);
    return c.json(
      {
        error: {
          message: `Could not save report: ${(err as Error).message}`,
          code: "DB_ERROR",
        },
      },
      500
    );
  }
});

// List reports for an audit (CSM-facing).
router.get("/:auditId/reports", async (c) => {
  const auditId = c.req.param("auditId");
  const reports = await prisma.linkedinReport.findMany({
    where: { linkedinAuditId: auditId },
    orderBy: { publishedAt: "desc" },
  });
  return c.json({ data: reports.map(serialize) });
});

router.delete("/:id", async (c) => {
  await prisma.linkedinAudit.delete({ where: { id: c.req.param("id") } });
  return c.json({ data: { ok: true } });
});

export { router as linkedinRouter };
