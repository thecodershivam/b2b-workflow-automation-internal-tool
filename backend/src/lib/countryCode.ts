const LOCATION_TO_ISO: Record<string, string> = {
  // India
  bangalore: "in", bengaluru: "in", mumbai: "in", delhi: "in", "new delhi": "in",
  hyderabad: "in", pune: "in", chennai: "in", kolkata: "in", noida: "in",
  gurgaon: "in", gurugram: "in", ahmedabad: "in", jaipur: "in", chandigarh: "in",
  kochi: "in", thiruvananthapuram: "in", indore: "in", lucknow: "in",
  india: "in",

  // USA
  "new york": "us", "san francisco": "us", "los angeles": "us", chicago: "us",
  seattle: "us", austin: "us", boston: "us", denver: "us", atlanta: "us",
  dallas: "us", houston: "us", miami: "us", "san jose": "us", "san diego": "us",
  portland: "us", phoenix: "us", philadelphia: "us", "washington dc": "us",
  raleigh: "us", nashville: "us", minneapolis: "us", detroit: "us",
  usa: "us", "united states": "us", us: "us",

  // UK
  london: "gb", manchester: "gb", birmingham: "gb", edinburgh: "gb",
  glasgow: "gb", bristol: "gb", leeds: "gb", liverpool: "gb", cambridge: "gb",
  oxford: "gb", uk: "gb", "united kingdom": "gb", england: "gb",

  // UAE
  dubai: "ae", "abu dhabi": "ae", sharjah: "ae", uae: "ae",

  // Canada
  toronto: "ca", vancouver: "ca", montreal: "ca", ottawa: "ca", calgary: "ca",
  canada: "ca",

  // Australia
  sydney: "au", melbourne: "au", brisbane: "au", perth: "au",
  australia: "au",

  // Germany
  berlin: "de", munich: "de", frankfurt: "de", hamburg: "de",
  germany: "de",

  // Singapore
  singapore: "sg",

  // Netherlands
  amsterdam: "nl", rotterdam: "nl", netherlands: "nl",

  // Ireland
  dublin: "ie", ireland: "ie",

  // Israel
  "tel aviv": "il", israel: "il",

  // Japan
  tokyo: "jp", japan: "jp",

  // France
  paris: "fr", france: "fr",

  // Sweden
  stockholm: "se",

  // Spain
  barcelona: "es", madrid: "es",

  // Switzerland
  zurich: "ch",

  // Poland
  warsaw: "pl", krakow: "pl",

  // Brazil
  "sao paulo": "br", brazil: "br",

  // Philippines
  manila: "ph", philippines: "ph",
};

// Resolve a SINGLE location string to an ISO country code, or null when we
// can't confidently map it. Matching is exact-first, then "does this location
// contain a known city/country name" — we deliberately dropped the old reverse
// `key.includes(lower)` direction because it produced false positives for short
// inputs (e.g. a stray "in"/"us" token matching dozens of keys).
export function countryCodeForLocation(loc: string): string | null {
  const lower = loc.toLowerCase().trim();
  if (!lower) return null;
  if (LOCATION_TO_ISO[lower]) return LOCATION_TO_ISO[lower];
  // Longest keys first so "new delhi" wins over a bare "delhi" substring, etc.
  const keys = Object.keys(LOCATION_TO_ISO).sort((a, b) => b.length - a.length);
  for (const key of keys) {
    // Only match a known name when it appears as a whole word in the location.
    const re = new RegExp(`\\b${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
    if (re.test(lower)) return LOCATION_TO_ISO[key]!;
  }
  return null;
}

export function isIndiaLocation(loc: string): boolean {
  return countryCodeForLocation(loc) === "in";
}

// Resolve a list of locations to the FIRST confidently-mapped country code.
// Returns null when none can be mapped (callers should then OMIT the country
// filter rather than guessing — the old "default to us" behaviour silently sent
// India searches to the US job market).
export function resolveCountryCode(locations: string[]): string | null {
  for (const loc of locations) {
    const code = countryCodeForLocation(loc);
    if (code) return code;
  }
  return null;
}

export function mapPostedWithinDays(
  days: number,
): "all" | "today" | "3days" | "week" | "month" {
  if (days <= 1) return "today";
  if (days <= 3) return "3days";
  if (days <= 7) return "week";
  if (days <= 30) return "month";
  return "all";
}
