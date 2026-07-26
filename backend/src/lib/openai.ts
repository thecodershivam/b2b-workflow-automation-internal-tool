import { env } from "../env";

// NOTE: This module is named "openai" for historical reasons, but actually calls
// Anthropic's Messages API. All AI in the app routes through here.
// Public function signatures are unchanged so all consumers keep working.

// 3-tier model system — pick by stakes, not by reflex.
// Premium: high-stakes user-facing content (CV the candidate ships, outreach emails sent to real people).
export const AI_PREMIUM_MODEL = "claude-opus-4-7";
// Reasoning: substantive analysis and mid-stakes generation.
export const AI_REASONING_MODEL = "claude-sonnet-4-6";
// Parse: structural extraction, scoring, short transactional outputs.
export const AI_PARSE_MODEL = "claude-haiku-4-5-20251001";

// Deprecated aliases — kept for back-compat. Prefer the tier names above.
export const AI_MODEL = AI_REASONING_MODEL;
export const AI_FAST_MODEL = AI_PARSE_MODEL;

export function isAiConfigured(): boolean {
  return !!env.ANTHROPIC_API_KEY;
}

export function extractJson<T = unknown>(text: string): T {
  // 1. ```json ... ``` fenced block, if present.
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenced?.[1]) {
    return JSON.parse(fenced[1].trim());
  }
  // 2. Try raw parse (model returned only JSON, as instructed).
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // 3. Fall back: pull first { ... last }. Handles preamble like
    //    "Here is the JSON:\n{ ... }" that some models add despite instructions.
    const first = trimmed.indexOf("{");
    const last = trimmed.lastIndexOf("}");
    if (first !== -1 && last > first) {
      return JSON.parse(trimmed.slice(first, last + 1));
    }
    throw new Error(
      `Could not parse JSON from model response. First 200 chars: ${trimmed.slice(0, 200)}`
    );
  }
}

interface ChatCompletionOptions {
  model: string;
  system?: string;
  prompt: string;
  maxTokens?: number;
  temperature?: number;
  // Mark the `system` block for ephemeral prompt caching (5-min TTL).
  // Anthropic silently ignores cache_control on blocks under 1024 input
  // tokens (Sonnet) / 2048 (Opus 4.x), so pass it freely — there's no cost
  // for setting it on a too-small prompt; you just don't get the discount.
  cacheSystem?: boolean;
}

export async function chatCompletion(options: ChatCompletionOptions): Promise<string> {
  const { model, system, prompt, maxTokens = 4096, temperature = 0.3, cacheSystem = false } = options;

  const body: Record<string, unknown> = {
    model,
    max_tokens: maxTokens,
    messages: [{ role: "user", content: prompt }],
  };
  // Opus 4.7 deprecated `temperature`. Only send it for models that still accept it.
  if (!model.startsWith("claude-opus")) {
    body.temperature = temperature;
  }
  if (system) {
    body.system = cacheSystem
      ? [{ type: "text", text: system, cache_control: { type: "ephemeral" } }]
      : system;
  }

  const MAX_RETRIES = 3;
  const RETRYABLE = new Set([429, 529, 502, 503]);
  let response: Response | undefined;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(body),
    });

    if (response.ok || !RETRYABLE.has(response.status) || attempt === MAX_RETRIES) break;

    const delay = Math.min(1000 * 2 ** attempt, 8000);
    console.warn(`[Anthropic] ${response.status} on attempt ${attempt + 1}, retrying in ${delay}ms...`);
    await new Promise((r) => setTimeout(r, delay));
  }

  if (!response!.ok) {
    const errText = await response!.text();
    console.error(`[Anthropic] API error ${response!.status} (model: ${model}, key: ${env.ANTHROPIC_API_KEY?.slice(0, 12)}...): ${errText.slice(0, 300)}`);
    throw new Error(`Anthropic API error ${response!.status}: ${errText}`);
  }

  const result = (await response!.json()) as {
    content?: Array<{ type: string; text?: string }>;
  };

  const text = result.content?.find((b) => b.type === "text")?.text ?? "";
  if (!text) {
    throw new Error("Anthropic returned empty response");
  }

  return text;
}
