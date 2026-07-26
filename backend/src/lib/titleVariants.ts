// Title matching for the job-scan gate. The CSM enters one or more "must-match"
// title phrases (e.g. "Business Analyst", "VP Operations") plus optional
// aliases. We expand each phrase into a wide variant set — plurals, seniority
// prefixes, suffixes, common abbreviations (BA, PM, VP, COO …), "of"
// insertions and word reordering — so a single "VP Operations" still matches
// "Vice President of Operations" or "Senior Vice President, Operations".
//
// All matching is done on a normalized form: lowercase, punctuation stripped,
// whitespace collapsed. Each job title is normalized once and tested against
// variants (substring) AND against a per-phrase token-presence check, which
// is stricter than the legacy "loose" mode but more forgiving than pure
// substring matching for senior titles whose surface form varies wildly.

const SENIORITY_PREFIXES = [
  "junior",
  "jr",
  "associate",
  "entry",
  "senior",
  "sr",
  "lead",
  "principal",
  "staff",
  "head of",
  "head",
  "vp",
  "vice president",
  "svp",
  "evp",
  "chief",
  "director",
  "global",
  "regional",
];

const SENIORITY_SUFFIXES = ["i", "ii", "iii", "iv", "1", "2", "3"];

// Bidirectional abbreviation map. Lookup is exact-token (after normalization).
// Generated variants substitute abbr↔full inside phrases in either direction.
const ABBR_TO_PHRASE: Record<string, string[]> = {
  ba: ["business analyst"],
  pm: ["product manager", "project manager"],
  swe: ["software engineer"],
  sde: ["software development engineer", "software engineer"],
  ds: ["data scientist"],
  da: ["data analyst"],
  qa: ["quality assurance", "quality analyst", "test engineer"],
  hr: ["human resources"],
  hrbp: ["hr business partner"],
  ux: ["user experience"],
  ui: ["user interface"],
  sre: ["site reliability engineer"],
  devops: ["devops engineer"],
  cs: ["customer success"],
  csm: ["customer success manager"],
  // Senior leadership abbreviations — added so "VP Operations" expands to
  // match "Vice President of Operations" and back.
  vp: ["vice president"],
  svp: ["senior vice president"],
  evp: ["executive vice president"],
  avp: ["associate vice president"],
  ceo: ["chief executive officer"],
  coo: ["chief operating officer", "chief operations officer"],
  cto: ["chief technology officer"],
  cfo: ["chief financial officer"],
  cmo: ["chief marketing officer"],
  cio: ["chief information officer"],
  chro: ["chief human resources officer"],
  cro: ["chief revenue officer"],
  cso: ["chief strategy officer"],
  cpo: ["chief product officer", "chief people officer"],
  cdo: ["chief data officer", "chief digital officer"],
  ciso: ["chief information security officer"],
};

export function normalizeTitle(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Strip parenthetical content like "Chief Operations Officer (COO)" → returns
// the cleaned phrase plus the parenthetical content as a separate variant.
function stripParens(s: string): { cleaned: string; inside: string[] } {
  const inside: string[] = [];
  const cleaned = s
    .replace(/\(([^)]*)\)/g, (_, inner: string) => {
      const t = inner.trim();
      if (t) inside.push(t);
      return " ";
    })
    .replace(/\s+/g, " ")
    .trim();
  return { cleaned, inside };
}

function singularize(token: string): string {
  if (token.length < 4) return token;
  if (token.endsWith("ies")) return token.slice(0, -3) + "y";
  if (token.endsWith("ses")) return token.slice(0, -2);
  if (token.endsWith("s") && !token.endsWith("ss")) return token.slice(0, -1);
  return token;
}

// Connector tokens we don't want to enforce as mandatory in the token-presence
// gate. "Director of Operations" and "Director, Operations" should match
// equally — "of" is glue, not a meaningful filter.
const TOKEN_STOPWORDS = new Set(["of", "the", "and", "a", "an", "to", "for", "in", "on", "at"]);

function filterStopwords(tokens: string[]): string[] {
  return tokens.filter((t) => !TOKEN_STOPWORDS.has(t));
}

// Collapse known multi-word leadership phrases to their abbreviation form
// inside an already-normalized title. This lets the token-presence gate
// treat "Senior Vice President, Global Operations" the same as "Senior VP,
// Global Operations" — both end up with {senior, vp, global, operation}.
// Applied to both phrase token-sets and the candidate title before tokenizing.
function canonicalizeAbbreviations(normalized: string): string {
  let out = normalized;
  for (const [abbr, fulls] of Object.entries(ABBR_TO_PHRASE)) {
    for (const full of fulls) {
      if (full.includes(" ") && out.includes(full)) {
        out = out.split(full).join(abbr);
      }
    }
  }
  return out;
}

function singularizePhrase(phrase: string): string {
  return phrase
    .split(/\s+/)
    .map((t) => singularize(t))
    .join(" ");
}

// Substitute an abbreviation token with each of its expansions (and vice versa)
// inside a phrase. Returns a list of resulting phrases including the original.
function substituteAbbreviations(phrase: string): string[] {
  const tokens = phrase.split(/\s+/).filter(Boolean);
  const results = new Set<string>();
  results.add(phrase);

  // Forward: replace abbreviation tokens with their full forms (single-token swap).
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (!t) continue;
    const expansions = ABBR_TO_PHRASE[t];
    if (!expansions) continue;
    for (const full of expansions) {
      const next = [...tokens.slice(0, i), full, ...tokens.slice(i + 1)].join(" ");
      results.add(next);
    }
  }

  // Reverse: when a multi-word full form appears inside the phrase, also accept
  // its abbreviation. e.g. "vice president operations" → "vp operations".
  for (const [abbr, fulls] of Object.entries(ABBR_TO_PHRASE)) {
    for (const full of fulls) {
      if (phrase === full || phrase.startsWith(full + " ") || phrase.endsWith(" " + full) || phrase.includes(" " + full + " ")) {
        results.add(phrase.replace(full, abbr).replace(/\s+/g, " ").trim());
      }
    }
  }
  return [...results];
}

// "VP Operations" → also accept "VP of Operations" / "VP of the Operations".
// Inserts "of" right after a seniority word at the start of the phrase.
function insertOfVariants(phrase: string): string[] {
  const tokens = phrase.split(/\s+/).filter(Boolean);
  if (tokens.length < 2) return [phrase];
  const out = new Set<string>([phrase]);

  // Try inserting "of" after position 1, 2, 3 — when the leading token(s) form
  // a seniority/leadership word ("director", "vp", "head", "chief", "vice
  // president", "global head", …).
  const cuts = [1, 2, 3];
  for (const i of cuts) {
    if (i >= tokens.length) break;
    const head = tokens.slice(0, i).join(" ");
    if (!isSeniorityHead(head)) continue;
    out.add([...tokens.slice(0, i), "of", ...tokens.slice(i)].join(" "));
  }
  return [...out];
}

function isSeniorityHead(head: string): boolean {
  return (
    SENIORITY_PREFIXES.includes(head) ||
    head === "vice president" ||
    head === "head of" ||
    /^(global|regional|deputy)\s+(director|head|vp|vice president|chief)/.test(head)
  );
}

// "Operations Director" / "Director Operations" / "Director of Operations" all
// describe the same role. When the phrase has a seniority word, generate the
// reordered companions.
function reorderVariants(phrase: string): string[] {
  const tokens = phrase.split(/\s+/).filter(Boolean);
  if (tokens.length < 2) return [phrase];
  const out = new Set<string>([phrase]);

  // Trailing seniority: "operations director" → "director operations",
  // "director of operations".
  const lastTwo = tokens.slice(-2).join(" ");
  const last = tokens[tokens.length - 1] ?? "";
  if (SENIORITY_PREFIXES.includes(last) || lastTwo === "vice president" || lastTwo === "head of") {
    const sliceCount = lastTwo === "vice president" || lastTwo === "head of" ? 2 : 1;
    const tail = tokens.slice(-sliceCount).join(" ");
    const body = tokens.slice(0, -sliceCount).join(" ");
    if (body) {
      out.add(`${tail} ${body}`);
      out.add(`${tail} of ${body}`);
    }
  }

  // Leading seniority: "director operations" → "operations director".
  const firstTwo = tokens.slice(0, 2).join(" ");
  const first = tokens[0] ?? "";
  if (SENIORITY_PREFIXES.includes(first) || firstTwo === "vice president" || firstTwo === "head of") {
    const sliceCount = firstTwo === "vice president" || firstTwo === "head of" ? 2 : 1;
    const head = tokens.slice(0, sliceCount).join(" ");
    const body = tokens.slice(sliceCount).join(" ");
    if (body) {
      out.add(`${body} ${head}`);
    }
  }

  return [...out];
}

// Generate all reasonable variants for one phrase. "exactSmart" expands
// aggressively; "loose" just returns the cleaned bare phrase (the loose gate
// uses token-presence, not phrase-substring).
export function expandTitleVariants(
  phrase: string,
  mode: "exact_smart" | "loose" = "exact_smart",
): string[] {
  const { cleaned: rawClean, inside } = stripParens(phrase);
  const base = normalizeTitle(rawClean);
  if (!base) return [];

  const out = new Set<string>();
  out.add(base);
  out.add(singularizePhrase(base));

  // Always include parenthetical content as standalone variants — they're
  // usually abbreviations or alternative names ("Chief Operations Officer
  // (COO)" → also accept "COO" alone).
  for (const i of inside) {
    const n = normalizeTitle(i);
    if (n) {
      out.add(n);
      // Apply abbreviation expansion to the parenthetical too.
      for (const exp of substituteAbbreviations(n)) out.add(exp);
    }
  }

  if (mode === "loose") return [...out];

  // Seed: phrase plus singularized phrase plus parenthetical variants. Expand
  // each through: abbreviations → reorder → "of"-insertion → seniority pre/suf.
  const seeds = new Set<string>(out);

  // Layer 1: abbreviation substitution
  for (const s of seeds) {
    for (const v of substituteAbbreviations(s)) out.add(v);
  }
  // Layer 2: word reordering on everything we have so far
  for (const s of [...out]) {
    for (const v of reorderVariants(s)) out.add(v);
  }
  // Layer 3: "of" insertions on everything so far
  for (const s of [...out]) {
    for (const v of insertOfVariants(s)) out.add(v);
  }
  // Layer 4: seniority prefix variants — "senior business analyst", "sr ba" …
  // Skip if the phrase already starts with a seniority word so we don't get
  // "senior senior vice president".
  for (const s of [...out]) {
    const firstTok = s.split(/\s+/)[0] ?? "";
    if (SENIORITY_PREFIXES.includes(firstTok)) continue;
    if (s.startsWith("vice president") || s.startsWith("head of")) continue;
    for (const p of SENIORITY_PREFIXES) out.add(`${p} ${s}`);
  }
  // Layer 5: seniority suffix variants — "business analyst ii", "business analyst 2" …
  for (const s of [...out]) {
    for (const suf of SENIORITY_SUFFIXES) out.add(`${s} ${suf}`);
  }
  return [...out];
}

export interface TitleGateConfig {
  titles: string[]; // CSM-entered must-match phrases (1+)
  aliases?: string[]; // optional extra phrases treated identically
  mode: "exact_smart" | "loose";
  excludeKeywords?: string[]; // hard-reject if any of these appear in title
}

interface CompiledGate {
  positiveVariants: string[]; // normalized phrases for substring matching
  positiveTokens: Set<string>[]; // per-title token sets for loose/fallback mode
  negativeTokens: string[]; // normalized tokens for exclusion
}

export function compileTitleGate(cfg: TitleGateConfig): CompiledGate {
  const phrases = [...cfg.titles, ...(cfg.aliases ?? [])].filter((s) => s.trim());
  const variants = new Set<string>();
  const tokenSets: Set<string>[] = [];

  for (const phrase of phrases) {
    // Strip parens BEFORE token extraction so "Chief Operations Officer (COO)"
    // tokenizes as {chief, operation, officer} — without "coo" polluting the
    // mandatory-token set.
    const { cleaned, inside } = stripParens(phrase);
    for (const v of expandTitleVariants(phrase, cfg.mode)) variants.add(v);
    const tokens = filterStopwords(canonicalizeAbbreviations(normalizeTitle(cleaned)).split(/\s+/).filter(Boolean));
    if (tokens.length > 0) tokenSets.push(new Set(tokens.map(singularize)));
    for (const i of inside) {
      const t = filterStopwords(canonicalizeAbbreviations(normalizeTitle(i)).split(/\s+/).filter(Boolean));
      if (t.length > 0) tokenSets.push(new Set(t.map(singularize)));
    }
  }

  const negativeTokens = (cfg.excludeKeywords ?? [])
    .flatMap((k) => normalizeTitle(k).split(/\s+/))
    .filter(Boolean);

  return {
    positiveVariants: [...variants],
    positiveTokens: tokenSets,
    negativeTokens,
  };
}

// Returns true if the job title passes the gate.
//   - "exact_smart": at least one variant phrase appears as a substring of the
//     normalized title (with smart expansion already applied). FALLBACK: if no
//     substring hits, accept the title when every token of at least one input
//     phrase is present (handles wild title reorderings like "Senior Vice
//     President, Global Operations & Service Delivery").
//   - "loose": every token of at least one title-phrase is present in the title.
//   - In either mode, jobs whose title contains ANY exclude keyword are rejected.
export function titlePassesGate(
  jobTitle: string,
  gate: CompiledGate,
  mode: "exact_smart" | "loose",
): boolean {
  const norm = normalizeTitle(jobTitle);
  if (!norm) return false;

  // Hard negative — reject if any exclude keyword appears.
  for (const neg of gate.negativeTokens) {
    if (neg && norm.includes(neg)) return false;
  }

  // No positive criteria at all → gate is disabled, accept everything that
  // isn't excluded.
  if (gate.positiveVariants.length === 0 && gate.positiveTokens.length === 0) {
    return true;
  }

  if (mode === "exact_smart") {
    for (const v of gate.positiveVariants) {
      if (v && norm.includes(v)) return true;
    }
    // Token-presence fallback within exact_smart. Still strict — every token
    // of at least one input phrase must appear — but handles surface-form
    // shuffling that variant generation can't enumerate.
    const titleTokens = new Set(filterStopwords(canonicalizeAbbreviations(norm).split(/\s+/)).map(singularize));
    for (const phraseTokens of gate.positiveTokens) {
      // Skip 1-token phrases at this layer — too permissive ("Operations"
      // would match a million titles). Need at least 2 tokens for the
      // fallback to be meaningful.
      if (phraseTokens.size < 2) continue;
      let allPresent = true;
      for (const t of phraseTokens) {
        if (!titleTokens.has(t)) {
          allPresent = false;
          break;
        }
      }
      if (allPresent) return true;
    }
    return false;
  }

  // loose: every token of at least one phrase must be present
  const titleTokens = new Set(filterStopwords(canonicalizeAbbreviations(norm).split(/\s+/)).map(singularize));
  for (const phraseTokens of gate.positiveTokens) {
    let allPresent = true;
    for (const t of phraseTokens) {
      if (!titleTokens.has(t)) {
        allPresent = false;
        break;
      }
    }
    if (allPresent) return true;
  }
  return false;
}
