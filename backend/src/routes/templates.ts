import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { prisma } from "../prisma";
import { serialize } from "../lib/serialize";
import { requireAuth, type AppEnv } from "../lib/middleware";
import { findBuiltInDefault } from "../lib/templates";

const router = new Hono<AppEnv>();

const TEMPLATE_KINDS = ["followup1", "followup2", "dm_variant", "initial"] as const;
const DM_CATEGORIES = ["recruiter", "hiring_manager", "director_plus", "generic"] as const;
const SENIORITY_BANDS = ["early", "mid", "senior", "any"] as const;

// List templates. Optional filters: kind, dmCategory, clientId, seniorityBand.
// When clientId is given, returns both that client's overrides AND the global
// defaults — let the UI sort which it prefers (clientId match wins).
router.get("/", async (c) => {
  const kind = c.req.query("kind");
  const dmCategory = c.req.query("dmCategory");
  const clientId = c.req.query("clientId");
  const seniorityBand = c.req.query("seniorityBand");

  const items = await prisma.emailTemplate.findMany({
    where: {
      ...(kind ? { kind } : {}),
      ...(dmCategory ? { dmCategory } : {}),
      ...(seniorityBand ? { seniorityBand } : {}),
      ...(clientId
        ? { OR: [{ clientId }, { clientId: null }] }
        : { clientId: null }),
    },
    orderBy: [{ kind: "asc" }, { dmCategory: "asc" }, { seniorityBand: "asc" }],
  });

  return c.json({ data: items.map((t) => serialize(t)) });
});

// Create a custom template. Always belongs to the global library unless a
// clientId is provided. Custom templates are isBuiltIn=false and survive
// future seed bumps.
const CreateSchema = z.object({
  kind: z.enum(TEMPLATE_KINDS),
  dmCategory: z.enum(DM_CATEGORIES),
  seniorityBand: z.enum(SENIORITY_BANDS).default("any"),
  name: z.string().trim().min(1).max(200),
  subjectTemplate: z.string().min(1),
  bodyTemplate: z.string().min(1),
  clientId: z.string().optional().nullable(),
});

router.post("/", requireAuth, zValidator("json", CreateSchema), async (c) => {
  const data = c.req.valid("json");
  try {
    const created = await prisma.emailTemplate.create({
      data: {
        kind: data.kind,
        dmCategory: data.dmCategory,
        seniorityBand: data.seniorityBand,
        name: data.name,
        subjectTemplate: data.subjectTemplate,
        bodyTemplate: data.bodyTemplate,
        clientId: data.clientId ?? null,
        isBuiltIn: false,
        version: 1,
      },
    });
    return c.json({ data: serialize(created) });
  } catch (err) {
    return c.json(
      { error: { message: `Could not create template: ${(err as Error).message}`, code: "CREATE_FAILED" } },
      400
    );
  }
});

// Edit subject/body/name on an existing template. Editing a built-in mutates
// it in place (CSM customizes the global default); kind/category/band/clientId
// are immutable after creation.
const UpdateSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  subjectTemplate: z.string().min(1).optional(),
  bodyTemplate: z.string().min(1).optional(),
});

router.patch("/:id", requireAuth, zValidator("json", UpdateSchema), async (c) => {
  const id = c.req.param("id");
  const data = c.req.valid("json");
  const existing = await prisma.emailTemplate.findUnique({ where: { id } });
  if (!existing) {
    return c.json({ error: { message: "Template not found", code: "NOT_FOUND" } }, 404);
  }
  const updated = await prisma.emailTemplate.update({
    where: { id },
    data: {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.subjectTemplate !== undefined ? { subjectTemplate: data.subjectTemplate } : {}),
      ...(data.bodyTemplate !== undefined ? { bodyTemplate: data.bodyTemplate } : {}),
    },
  });
  return c.json({ data: serialize(updated) });
});

// Reset a built-in template back to its seeded default. No-op for custom
// templates (returns 400).
router.post("/:id/reset", requireAuth, async (c) => {
  const id = c.req.param("id");
  const existing = await prisma.emailTemplate.findUnique({ where: { id } });
  if (!existing) {
    return c.json({ error: { message: "Template not found", code: "NOT_FOUND" } }, 404);
  }
  if (!existing.isBuiltIn) {
    return c.json(
      { error: { message: "Custom templates cannot be reset — delete instead", code: "NOT_BUILTIN" } },
      400
    );
  }
  const builtIn = findBuiltInDefault(
    existing.kind,
    existing.dmCategory as "recruiter" | "hiring_manager" | "director_plus" | "generic",
    existing.seniorityBand as "early" | "mid" | "senior" | "any"
  );
  if (!builtIn) {
    return c.json(
      { error: { message: "No built-in default for this template", code: "NO_DEFAULT" } },
      404
    );
  }
  const updated = await prisma.emailTemplate.update({
    where: { id },
    data: {
      name: builtIn.name,
      subjectTemplate: builtIn.subjectTemplate,
      bodyTemplate: builtIn.bodyTemplate,
    },
  });
  return c.json({ data: serialize(updated) });
});

// Delete a template. Built-ins cannot be deleted (use reset instead) because
// the seeder would re-create them on next startup anyway.
router.delete("/:id", requireAuth, async (c) => {
  const id = c.req.param("id");
  const existing = await prisma.emailTemplate.findUnique({ where: { id } });
  if (!existing) {
    return c.json({ error: { message: "Template not found", code: "NOT_FOUND" } }, 404);
  }
  if (existing.isBuiltIn) {
    return c.json(
      { error: { message: "Built-in templates cannot be deleted — use reset", code: "IS_BUILTIN" } },
      400
    );
  }
  await prisma.emailTemplate.delete({ where: { id } });
  return c.json({ data: { id } });
});

export { router as templatesRouter };
