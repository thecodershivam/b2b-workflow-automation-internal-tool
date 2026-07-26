import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { prisma } from "../prisma";
import type { AppEnv } from "../lib/middleware";
import {
  isGrowthtoolkitConfigured,
  findEmail,
  verifyEmail,
  enrichLinkedin,
  isVerifierBlind,
} from "../lib/growthtoolkit";
import { resolveCompanyDomain, isSerperConfigured } from "../lib/serper";
import { findEmailViaApifyLinkedin, isApifyConfigured, ApifyApprovalRequiredError } from "../lib/apify";

// blitzapi linkedin-email-finder only returns useful results for ABROAD
// profiles — Indian profile lookups come back empty. We gate the fallback
// behind a coarse location/title sniff. Unknown-location → fire optimistically
// (volume-first), one wasted credit is cheaper than a missed abroad email.
const INDIA_LOCATION_SIGNALS = [
  "india", "bangalore", "bengaluru", "mumbai", "delhi", "noida", "gurgaon",
  "gurugram", "hyderabad", "chennai", "pune", "kolkata", "ahmedabad", "jaipur",
  "ncr",
];

function looksAbroad(...signals: (string | null | undefined)[]): boolean {
  const blob = signals.filter(Boolean).join(" ").toLowerCase();
  if (!blob.trim()) return true;
  return !INDIA_LOCATION_SIGNALS.some((s) => blob.includes(s));
}

// ============= SCHEMAS =============

const EnrichDmSchema = z.object({
  jobMatchId: z.string(),
  dmIndex: z.number().int().min(0),
  linkedinUrl: z.string().optional(),
  email: z.string().optional(),
  mode: z.enum(["quick", "deep"]).default("quick"),
});

const FindEmailSchema = z.object({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  domain: z.string().min(1),
});

const VerifyEmailSchema = z.object({
  email: z.string().email(),
});

// ============= TYPES =============

interface DecisionMaker {
  name: string;
  title: string;
  email?: string;
  linkedin?: string;
  confidence?: number;
  phone?: string;
  emailVerified?: boolean;
  enrichedAt?: string;
  category?: string;
  enrichmentLevel?: "quick" | "deep";
  enrichmentMethod?: "linkedin" | "email_finder" | "pattern_verified" | "none";
  mxProvider?: string;
}

// ============= HELPERS =============

export function parseDecisionMakers(raw: string | null): DecisionMaker[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function extractNameParts(fullName: string): {
  firstName: string;
  lastName: string;
} {
  const parts = fullName.trim().split(/\s+/);
  const first = parts[0] ?? "";
  if (parts.length <= 1) return { firstName: first, lastName: "" };
  return {
    firstName: first,
    lastName: parts.slice(1).join(" "),
  };
}

const KNOWN_DOMAINS: Record<string, string> = {
  "tata consultancy services": "tcs.com",
  tcs: "tcs.com",
  infosys: "infosys.com",
  wipro: "wipro.com",
  "hcl technologies": "hcltech.com",
  flipkart: "flipkart.com",
  razorpay: "razorpay.com",
  freshworks: "freshworks.com",
  zoho: "zoho.com",
  swiggy: "swiggy.com",
  zomato: "zomato.com",
  phonepe: "phonepe.com",
  meesho: "meesho.com",
  cred: "cred.club",
  paytm: "paytm.com",
  ola: "olacabs.com",
  "byju's": "byjus.com",
  unacademy: "unacademy.com",
  groww: "groww.in",
  zerodha: "zerodha.com",
  amazon: "amazon.com",
  google: "google.com",
  microsoft: "microsoft.com",
  meta: "meta.com",
  apple: "apple.com",
  netflix: "netflix.com",
  uber: "uber.com",
  salesforce: "salesforce.com",
  adobe: "adobe.com",
  oracle: "oracle.com",
  sap: "sap.com",
  ibm: "ibm.com",
  accenture: "accenture.com",
  deloitte: "deloitte.com",
  kpmg: "kpmg.com",
  "ernst & young": "ey.com",
  ey: "ey.com",
  pwc: "pwc.com",
  pricewaterhousecoopers: "pwc.com",
  "goldman sachs": "goldmansachs.com",
  "jpmorgan chase": "jpmorgan.com",
  jpmorgan: "jpmorgan.com",
  "morgan stanley": "morganstanley.com",
  disney: "disney.com",
  luxoft: "luxoft.com",
  equilend: "equilend.com",
  kroll: "kroll.com",
  "state street": "statestreet.com",
  "pratt & whitney": "prattwhitney.com",
  "pratt and whitney": "prattwhitney.com",
  atkinsrealis: "atkinsrealis.com",
};

const STRIP_SUFFIXES =
  /\b(private|pvt\.?|ltd\.?|limited|technologies|technology|solutions|consulting|consultancy|services|india|inc\.?|corp\.?|corporation|llc|llp|group|infotech|infosystems|software|systems|enterprises?|co\.?|the)\b/gi;

export function domainFromCompany(company: string): string {
  const lower = company.toLowerCase().trim();

  const known = KNOWN_DOMAINS[lower];
  if (known) return known;

  const cleaned = lower
    .replace(STRIP_SUFFIXES, "")
    .replace(/[^a-z0-9]/g, "")
    .trim();

  const knownCleaned = KNOWN_DOMAINS[cleaned];
  if (knownCleaned) return knownCleaned;

  return cleaned ? `${cleaned}.com` : `${lower.replace(/[^a-z0-9]/g, "")}.com`;
}

function normalizeLinkedinUrl(url: string): string {
  let normalized = url.trim();
  if (!normalized.startsWith("http")) {
    normalized = `https://${normalized}`;
  }
  return normalized.replace(/\/+$/, "");
}

interface EnrichOutcome {
  dm: DecisionMaker;
  found: boolean;
  foundEmail: boolean;
  foundPhone: boolean;
  emailStatus?: string;
  domainTried?: string;
  resolvedDomain?: string | null;
  method?: "linkedin" | "email_finder" | "pattern_verified" | "none";
  mxProvider?: string | null;
  error?: string;
  linkedinCreditsExhausted?: boolean;
}

function buildEmailPatterns(
  firstName: string,
  lastName: string,
  domain: string
): string[] {
  const first = firstName.toLowerCase().replace(/[^a-z0-9]/g, "");
  const last = lastName.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!first || !last) return [];
  const f = first[0]!;
  const l = last[0]!;
  return [
    `${first}.${last}@${domain}`,
    `${first}${last}@${domain}`,
    `${first}@${domain}`,
    `${f}${last}@${domain}`,
    `${first}${l}@${domain}`,
    `${last}.${first}@${domain}`,
    `${last}@${domain}`,
    `${first}_${last}@${domain}`,
  ];
}

interface PatternVerifyResult {
  email: string | null;
  mxProvider: string | null;
  attemptsUsed: number;
  abortedBlind: boolean;
}

async function patternVerifyChain(
  firstName: string,
  lastName: string,
  domain: string,
  maxAttempts = 4
): Promise<PatternVerifyResult> {
  const patterns = buildEmailPatterns(firstName, lastName, domain).slice(
    0,
    maxAttempts
  );
  let mxProvider: string | null = null;
  let attempts = 0;
  for (const candidate of patterns) {
    attempts++;
    try {
      const v = await verifyEmail(candidate);
      mxProvider = v.mxProvider ?? mxProvider;
      console.log(
        `[enrich] pattern verify "${candidate}" -> status=${v.status} isValid=${v.isValid} mx=${v.mxDomain ?? "?"} provider=${v.mxProvider ?? "?"}`
      );
      if (v.isValid || v.status === "valid") {
        return { email: candidate, mxProvider, attemptsUsed: attempts, abortedBlind: false };
      }
      if (isVerifierBlind(v.mxProvider)) {
        console.log(
          `[enrich] verifier-blind MX (${v.mxProvider}) for ${domain} — aborting pattern fan-out after ${attempts} attempt(s)`
        );
        return { email: null, mxProvider, attemptsUsed: attempts, abortedBlind: true };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "verify failed";
      if (msg.includes("Insufficient credits")) throw err;
      console.warn(`[enrich] pattern verify error for "${candidate}": ${msg}`);
    }
  }
  return { email: null, mxProvider, attemptsUsed: attempts, abortedBlind: false };
}

export async function enrichSingleDm(
  dm: DecisionMaker,
  company: string,
  mode: "quick" | "deep",
  cachedDomain: string | null
): Promise<EnrichOutcome> {
  const startingEmail = dm.email ?? null;
  const startingPhone = dm.phone ?? null;
  let enrichedEmail: string | null = startingEmail;
  let enrichedPhone: string | null = startingPhone;
  let emailVerified = dm.emailVerified ?? false;
  let emailStatus: string | undefined;
  let domainTried: string | undefined;
  let resolvedDomain: string | null = cachedDomain;
  let method: "linkedin" | "email_finder" | "pattern_verified" | "none" = "none";
  let mxProvider: string | null = dm.mxProvider ?? null;
  let upgradedLevel: "quick" | "deep" = mode;
  let linkedinCreditsExhausted = false;

  try {
    // Step 1: LinkedIn enrichment — PRIMARY when we have a URL.
    // LinkedIn is the only growthtoolkit endpoint with real coverage; email-finder
    // is a small lookup DB that misses most modern companies. Burning the credit
    // here is a strict win.
    let linkedinLocation: string | null = null;
    let linkedinRanCleanly = false;
    if (dm.linkedin) {
      try {
        const linkedinData = await enrichLinkedin(normalizeLinkedinUrl(dm.linkedin));
        linkedinRanCleanly = true;
        linkedinLocation = linkedinData.location ?? null;
        upgradedLevel = "deep";
        enrichedPhone = linkedinData.phone ?? enrichedPhone;
        dm.linkedin = linkedinData.linkedinUrl ?? dm.linkedin;
        if (!enrichedEmail && linkedinData.emails.length > 0) {
          enrichedEmail = linkedinData.emails[0] ?? null;
          method = "linkedin";
        } else if (linkedinData.phone && !startingPhone) {
          method = "linkedin";
        }
        if (linkedinData.fullName) dm.name = linkedinData.fullName;
        if (linkedinData.title) dm.title = linkedinData.title;
        console.log(
          `[enrich] linkedin primary ${dm.name} -> emails=${linkedinData.emails.length} (work=${linkedinData.workEmail ? "y" : "n"}) phone=${linkedinData.phone ? "y" : "n"}`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : "LinkedIn enrich failed";
        if (msg.includes("Insufficient credits")) {
          // LinkedIn Enrichment pool is drained — DON'T kill the pipeline.
          // Fall through to Email Finder + Verifier which have separate credit
          // pools and likely still have credits remaining.
          linkedinCreditsExhausted = true;
          console.warn(
            `[enrich] LinkedIn credits exhausted for ${dm.name} — falling through to email-finder`
          );
        } else {
          console.warn(`[enrich] LinkedIn primary failed for ${dm.name}: ${msg}`);
        }
      }
    }

    // Step 1b: blitzapi LinkedIn email finder — abroad-only fallback.
    // Fires only when GT enrichment ran cleanly but returned no email, the DM
    // has a LinkedIn URL, and the location signals point to an abroad profile.
    // The blitzapi actor doesn't work for Indian profiles, so we geo-gate to
    // avoid burning credits on guaranteed misses.
    if (
      !enrichedEmail &&
      dm.linkedin &&
      linkedinRanCleanly &&
      isApifyConfigured() &&
      looksAbroad(linkedinLocation, dm.title)
    ) {
      try {
        const fallback = await findEmailViaApifyLinkedin(normalizeLinkedinUrl(dm.linkedin));
        if (fallback.email) {
          enrichedEmail = fallback.email;
          method = "linkedin";
          console.log(
            `[enrich] blitzapi fallback ${dm.name} (loc="${linkedinLocation ?? "?"}") -> email=${fallback.email}`
          );
        } else {
          console.log(
            `[enrich] blitzapi fallback ${dm.name} (loc="${linkedinLocation ?? "?"}") -> no email`
          );
        }
        if (!enrichedPhone && fallback.phone) {
          enrichedPhone = fallback.phone;
        }
      } catch (err) {
        if (err instanceof ApifyApprovalRequiredError) {
          console.warn(`[enrich] blitzapi needs one-time approval: ${err.approvalUrl}`);
        } else {
          const msg = err instanceof Error ? err.message : "blitzapi fallback failed";
          console.warn(`[enrich] blitzapi fallback failed for ${dm.name}: ${msg}`);
        }
      }
    }

    // Step 2: email-finder — only if we still have no email.
    // For DMs with a LinkedIn URL this is a long-tail backup (big-name cache hits).
    // For DMs without a LinkedIn URL this is the primary path.
    if (!enrichedEmail && dm.name) {
      const { firstName, lastName } = extractNameParts(dm.name);
      if (firstName && lastName) {
        if (!resolvedDomain && isSerperConfigured()) {
          resolvedDomain = await resolveCompanyDomain(company);
        }
        domainTried = resolvedDomain ?? domainFromCompany(company);
        try {
          const emailResult = await findEmail(firstName, lastName, domainTried);
          emailStatus = emailResult.status;
          console.log(
            `[enrich] findEmail name="${firstName} ${lastName}" company="${company}" domain="${domainTried}" -> email=${emailResult.email ?? "null"} status=${emailResult.status}`
          );
          if (emailResult.email) {
            enrichedEmail = emailResult.email;
            method = "email_finder";
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : "findEmail failed";
          if (msg.includes("Insufficient credits")) throw err;
          console.warn(`[enrich] findEmail error for ${dm.name}: ${msg}`);
        }
      } else {
        console.log(
          `[enrich] findEmail skipped: name "${dm.name}" missing first or last name`
        );
      }
    }

    // Step 3: pattern-verify chain — only if still no email AND LinkedIn either
    // wasn't available or its credits were exhausted (so it couldn't try).
    // Cheap-ish: capped at 4 verify attempts, aborts on Google/M365 MX.
    if (!enrichedEmail && (!dm.linkedin || linkedinCreditsExhausted) && dm.name && domainTried) {
      const { firstName, lastName } = extractNameParts(dm.name);
      if (firstName && lastName) {
        console.log(
          `[enrich] pattern verify chain for ${dm.name} @ ${domainTried}`
        );
        try {
          const chain = await patternVerifyChain(firstName, lastName, domainTried);
          mxProvider = chain.mxProvider ?? mxProvider;
          if (chain.email) {
            enrichedEmail = chain.email;
            emailVerified = true;
            method = "pattern_verified";
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : "pattern verify failed";
          if (msg.includes("Insufficient credits")) throw err;
          console.warn(`[enrich] pattern verify error for ${dm.name}: ${msg}`);
        }
      }
    }

    // Verify any newly-found email (for non-pattern paths it hasn't been verified yet).
    if (
      enrichedEmail &&
      enrichedEmail !== startingEmail &&
      method !== "pattern_verified"
    ) {
      try {
        const verifyResult = await verifyEmail(enrichedEmail);
        emailVerified =
          verifyResult.isValid ||
          verifyResult.status === "valid" ||
          verifyResult.isDeliverable;
        mxProvider = verifyResult.mxProvider ?? mxProvider;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "verify failed";
        if (msg.includes("Insufficient credits")) throw err;
        console.warn(`[enrich] verify error for ${enrichedEmail}: ${msg}`);
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Enrichment failed";
    if (msg.includes("Insufficient credits")) {
      return {
        dm,
        found: false,
        foundEmail: false,
        foundPhone: false,
        emailStatus,
        domainTried,
        resolvedDomain,
        method,
        mxProvider,
        error: "credits_exhausted",
      };
    }
    console.error(`[enrich] Error enriching ${dm.name}:`, msg);
    return {
      dm,
      found: false,
      foundEmail: false,
      foundPhone: false,
      emailStatus,
      domainTried,
      resolvedDomain,
      method,
      mxProvider,
      error: msg,
    };
  }

  const foundEmail = !!enrichedEmail && enrichedEmail !== startingEmail;
  const foundPhone = !!enrichedPhone && enrichedPhone !== startingPhone;
  const found = foundEmail || foundPhone;

  dm.email = enrichedEmail ?? dm.email;
  dm.phone = enrichedPhone ?? dm.phone;
  dm.emailVerified = emailVerified;
  if (mxProvider) dm.mxProvider = mxProvider;
  if (found) {
    dm.enrichmentMethod = method;
  } else if (dm.linkedin && method === "none") {
    dm.enrichmentMethod = "none";
  }

  if (found || mode === "deep") {
    dm.enrichedAt = new Date().toISOString();
    dm.enrichmentLevel = upgradedLevel;
  }

  return {
    dm,
    found,
    foundEmail,
    foundPhone,
    emailStatus,
    domainTried,
    resolvedDomain,
    method,
    mxProvider,
    // Surface when LinkedIn credits were exhausted but other paths still ran.
    // Lets the UI show a degraded-mode warning rather than a hard block.
    linkedinCreditsExhausted,
  };
}

// ============= ROUTER =============

const router = new Hono<AppEnv>();

router.post("/dm", zValidator("json", EnrichDmSchema), async (c) => {
  if (!isGrowthtoolkitConfigured()) {
    return c.json(
      { error: { message: "GROWTHTOOLKIT_API_KEY not set. Add it via ENV tab to enable enrichment.", code: "MISSING_KEY" } },
      400
    );
  }

  const { jobMatchId, dmIndex, mode } = c.req.valid("json");

  const jobMatch = await prisma.jobMatch.findUnique({ where: { id: jobMatchId } });
  if (!jobMatch) {
    return c.json({ error: { message: "Job match not found", code: "NOT_FOUND" } }, 404);
  }

  const dms = parseDecisionMakers(jobMatch.decisionMakers);
  if (dmIndex >= dms.length) {
    return c.json(
      { error: { message: `Decision maker index ${dmIndex} out of range (${dms.length} total)`, code: "INVALID_INDEX" } },
      400
    );
  }

  const dm = dms[dmIndex]!;
  const result = await enrichSingleDm(dm, jobMatch.company, mode, jobMatch.companyDomain);

  // Only return a hard 402 when ALL paths failed due to credits (e.g. Email
  // Finder also exhausted). When only LinkedIn credits are drained but email-
  // finder still ran, return a 200 with a warning so the CSM sees partial results.
  if (result.error === "credits_exhausted") {
    return c.json(
      { error: { message: "Growthtoolkit credits exhausted. Please recharge your account.", code: "CREDITS_EXHAUSTED" } },
      402
    );
  }

  dms[dmIndex] = result.dm;

  const updateData: { decisionMakers: string; companyDomain?: string } = {
    decisionMakers: JSON.stringify(dms),
  };
  if (result.resolvedDomain && result.resolvedDomain !== jobMatch.companyDomain) {
    updateData.companyDomain = result.resolvedDomain;
  }

  await prisma.jobMatch.update({
    where: { id: jobMatchId },
    data: updateData,
  });

  const activityDescription = (() => {
    const via = result.method && result.method !== "none" ? ` via ${result.method}` : "";
    if (result.foundEmail) {
      return `Found email${via}: ${result.dm.email} (verified: ${result.dm.emailVerified}) [${mode} mode]`;
    }
    if (result.foundPhone) {
      return `Found phone${via} for ${result.dm.name} [${mode} mode]`;
    }
    const tried = result.domainTried ? ` (tried domain ${result.domainTried}` : "";
    const status = result.emailStatus ? `, status=${result.emailStatus})` : tried ? ")" : "";
    const mx = result.mxProvider ? ` [mx=${result.mxProvider}]` : "";
    return `No contact found for ${result.dm.name}${tried}${status}${mx} [${mode} mode]`;
  })();

  await prisma.activity.create({
    data: {
      clientId: jobMatch.clientId,
      csmId: c.get("user")!.id,
      type: "dm_enriched",
      title: `Enriched DM: ${result.dm.name} at ${jobMatch.company}`,
      description: activityDescription,
    },
  });

  return c.json({
    data: {
      dm: result.dm,
      found: result.found,
      foundEmail: result.foundEmail,
      foundPhone: result.foundPhone,
      emailStatus: result.emailStatus,
      domainTried: result.domainTried,
      // When LinkedIn credits are exhausted but other paths still ran, surface a
      // warning so the frontend can show "degraded mode" instead of a hard error.
      warning: result.linkedinCreditsExhausted
        ? "LinkedIn Enrichment credits exhausted — used Email Finder fallback. Recharge LinkedIn credits for best results."
        : undefined,
    },
  });
});

router.post(
  "/find-email",
  zValidator("json", FindEmailSchema),
  async (c) => {
    if (!isGrowthtoolkitConfigured()) {
      return c.json(
        { error: { message: "GROWTHTOOLKIT_API_KEY not set. Add it via ENV tab to enable enrichment.", code: "MISSING_KEY" } },
        400
      );
    }

    const { firstName, lastName, domain } = c.req.valid("json");

    try {
      const result = await findEmail(firstName, lastName, domain);
      return c.json({ data: result });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Email finder failed";
      console.error("[enrich/find-email] Error:", message);
      return c.json({ error: { message, code: "ENRICHMENT_FAILED" } }, 500);
    }
  }
);

router.post(
  "/verify-email",
  zValidator("json", VerifyEmailSchema),
  async (c) => {
    if (!isGrowthtoolkitConfigured()) {
      return c.json(
        { error: { message: "GROWTHTOOLKIT_API_KEY not set. Add it via ENV tab to enable enrichment.", code: "MISSING_KEY" } },
        400
      );
    }

    const { email } = c.req.valid("json");

    try {
      const result = await verifyEmail(email);
      return c.json({ data: result });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Email verification failed";
      console.error("[enrich/verify-email] Error:", message);
      return c.json({ error: { message, code: "ENRICHMENT_FAILED" } }, 500);
    }
  }
);

export { router as enrichRouter };
