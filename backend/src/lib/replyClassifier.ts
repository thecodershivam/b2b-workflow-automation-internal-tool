import { AI_PARSE_MODEL, chatCompletion, extractJson, isAiConfigured } from "./openai";

// ── Reply categorization (Phase 2) ───────────────────────────────────────────
// Buckets an inbound reply into one of five categories so the CSM can triage.

export type ReplyCategory =
  | "interested"
  | "not_now"
  | "not_interested"
  | "auto_reply"
  | "unclear";

const AUTO_REPLY_PATTERNS = [
  /out of (the )?office/i,
  /automatic reply/i,
  /auto[-\s]?reply/i,
  /on (vacation|holiday|leave|annual leave)/i,
  /away from my (desk|email)/i,
  /i am currently (away|unavailable)/i,
  /thank you for your email.*(will respond|get back to you).*(when i return|upon my return)/i,
];

// Cheap pre-check before spending an AI call. Catches OOO autoresponders.
export function looksAutomated(subject: string | null, text: string): boolean {
  const blob = `${subject ?? ""}\n${text}`.slice(0, 1000);
  return AUTO_REPLY_PATTERNS.some((re) => re.test(blob));
}

export async function classifyReply(
  subject: string | null,
  text: string,
): Promise<ReplyCategory> {
  if (looksAutomated(subject, text)) return "auto_reply";
  if (!isAiConfigured() || !text.trim()) return "unclear";

  try {
    const result = await chatCompletion({
      model: AI_PARSE_MODEL,
      maxTokens: 200,
      system:
        "You categorize replies a job seeker received to a cold outreach email. Return ONLY valid JSON.",
      prompt: `Categorize this reply into exactly one category:
- "interested": positive, wants to talk, asks for CV/call/availability, forwards to the right person.
- "not_now": polite deferral — no current openings but keep in touch, revisit later, not hiring right now.
- "not_interested": clear no, not a fit, please remove me, unsubscribe.
- "auto_reply": out-of-office / automated bounce / vacation autoresponder.
- "unclear": cannot tell.

Reply subject: ${subject ?? "(none)"}
Reply body:
"""
${text.slice(0, 1500)}
"""

Return JSON: { "category": "interested" | "not_now" | "not_interested" | "auto_reply" | "unclear" }`,
    });
    const parsed = extractJson<{ category: ReplyCategory }>(result);
    const valid: ReplyCategory[] = [
      "interested",
      "not_now",
      "not_interested",
      "auto_reply",
      "unclear",
    ];
    return valid.includes(parsed.category) ? parsed.category : "unclear";
  } catch (e) {
    console.error("[ReplyClassifier] classification failed:", e);
    return "unclear";
  }
}
