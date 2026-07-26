const SENIORITY_KEYWORDS = /\b(junior|jr|associate|entry|intern|senior|sr|lead|staff|principal|director|head|vp|chief|manager|executive|c-level)\b/i;

export function getSeniorityPrefixes(years: number | null | undefined): string[] {
  if (!years || years <= 2) return ["Junior", "Associate"];
  if (years <= 6) return [];
  if (years <= 10) return ["Senior", "Lead"];
  return ["Principal", "Director", "Head of"];
}

export function getLinkedInExpLevel(years: number | null | undefined): string {
  if (!years || years < 1) return "1";   // Internship
  if (years <= 2) return "2";             // Entry level
  if (years <= 5) return "3";             // Associate
  if (years <= 10) return "4";            // Mid-Senior
  if (years <= 15) return "5";            // Director
  return "6";                              // Executive
}

// LinkedIn `f_E` accepts a comma-separated list of bands. Given a min/max
// experience range, return every band that overlaps.
export function getLinkedInExpRange(
  minYears: number | null | undefined,
  maxYears: number | null | undefined,
): string {
  const min = typeof minYears === "number" ? minYears : 0;
  const max = typeof maxYears === "number" ? maxYears : 30;
  const bandFor = (y: number) => {
    if (y < 1) return 1;
    if (y <= 2) return 2;
    if (y <= 5) return 3;
    if (y <= 10) return 4;
    if (y <= 15) return 5;
    return 6;
  };
  const lo = bandFor(min);
  const hi = bandFor(max);
  const bands: number[] = [];
  for (let b = lo; b <= hi; b++) bands.push(b);
  return bands.join(",");
}

// Wrap a multi-word phrase in quotes so search engines treat it as exact.
// Single tokens are returned as-is to avoid unnecessary noise on actors that
// don't honour quotes.
export function exactPhrase(role: string): string {
  const trimmed = role.trim();
  if (!trimmed) return trimmed;
  return /\s/.test(trimmed) ? `"${trimmed}"` : trimmed;
}

export function buildSearchRoles(roles: string[], years: number | null | undefined): string[] {
  const prefixes = getSeniorityPrefixes(years);
  if (prefixes.length === 0) return roles;

  const enriched: string[] = [];
  for (const role of roles) {
    enriched.push(role);
    if (!SENIORITY_KEYWORDS.test(role)) {
      for (const prefix of prefixes) {
        enriched.push(`${prefix} ${role}`);
      }
    }
  }
  return enriched;
}
