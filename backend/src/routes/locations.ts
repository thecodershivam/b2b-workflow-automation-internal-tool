import { Hono } from "hono";
import type { AppEnv } from "../lib/middleware";
import { cities, type CityEntry } from "../data/cities";

const router = new Hono<AppEnv>();

// Precompute searchable labels
const citiesWithLabels = cities.map((c) => ({
  ...c,
  label: c.state ? `${c.city}, ${c.state}, ${c.country}` : `${c.city}, ${c.country}`,
  searchKey: `${c.city} ${c.state} ${c.country}`.toLowerCase(),
}));

router.get("/search", async (c) => {
  const q = (c.req.query("q") ?? "").toLowerCase().trim();
  const limit = Math.min(Number(c.req.query("limit")) || 20, 50);

  if (q.length < 1) {
    return c.json({ data: [] });
  }

  const results = citiesWithLabels
    .filter((entry) => entry.searchKey.includes(q))
    .slice(0, limit)
    .map(({ city, state, country, label }) => ({ city, state, country, label }));

  return c.json({ data: results });
});

export { router as locationsRouter };
