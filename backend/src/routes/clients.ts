import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { existsSync } from "fs";
import path from "path";
import { prisma } from "../prisma";
import { serialize, arrayToJson } from "../lib/serialize";
import { requireAuth, type AppEnv } from "../lib/middleware";
import { CreateClientSchema, UpdateClientSchema } from "../types";

const router = new Hono<AppEnv>();

router.get("/", async (c) => {
  const user = c.get("user");
  const isAdmin = (user as any)?.role === "admin";
  let csmId = c.req.query("csmId");
  if (!isAdmin && user) {
    csmId = user.id;
  }
  const status = c.req.query("status");
  const search = c.req.query("search");

  const clients = await prisma.client.findMany({
    where: {
      ...(csmId ? { assignedCsmId: csmId } : {}),
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { fullName: { contains: search } },
              { email: { contains: search } },
              { currentCompany: { contains: search } },
            ],
          }
        : {}),
    },
    include: {
      assignedCsm: { select: { id: true, name: true, email: true, image: true } },
      _count: {
        select: { outreaches: true, jobs: true, cvVariants: true },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  return c.json({
    data: clients.map((c) => ({
      ...serialize(c),
      outreachCount: c._count.outreaches,
      jobsCount: c._count.jobs,
      cvVariantsCount: c._count.cvVariants,
    })),
  });
});

router.get("/:id", async (c) => {
  const id = c.req.param("id");
  const client = await prisma.client.findUnique({
    where: { id },
    include: {
      assignedCsm: { select: { id: true, name: true, email: true, image: true } },
    },
  });
  if (!client) {
    return c.json({ error: { message: "Client not found", code: "NOT_FOUND" } }, 404);
  }
  return c.json({ data: serialize(client) });
});

router.post("/", zValidator("json", CreateClientSchema), async (c) => {
  const data = c.req.valid("json");
  const created = await prisma.client.create({
    data: { ...data },
    include: { assignedCsm: { select: { id: true, name: true, email: true, image: true } } },
  });
  await prisma.activity.create({
    data: {
      clientId: created.id,
      csmId: c.get("user")!.id,
      type: "client_created",
      title: `Client ${created.fullName} onboarded`,
    },
  });
  return c.json({ data: serialize(created) });
});

router.patch("/:id", zValidator("json", UpdateClientSchema), async (c) => {
  const id = c.req.param("id");
  const body = c.req.valid("json");
  const {
    targetRoles,
    targetIndustries,
    targetLocations,
    targetCompanies,
    blockedCompanies,
    skills,
    employmentType,
    startDate,
    endDate,
    ...rest
  } = body;

  const updated = await prisma.client.update({
    where: { id },
    data: {
      ...rest,
      ...(targetRoles !== undefined ? { targetRoles: arrayToJson(targetRoles) } : {}),
      ...(targetIndustries !== undefined
        ? { targetIndustries: arrayToJson(targetIndustries) }
        : {}),
      ...(targetLocations !== undefined
        ? { targetLocations: arrayToJson(targetLocations) }
        : {}),
      ...(targetCompanies !== undefined
        ? { targetCompanies: arrayToJson(targetCompanies) }
        : {}),
      ...(blockedCompanies !== undefined
        ? { blockedCompanies: arrayToJson(blockedCompanies) }
        : {}),
      ...(skills !== undefined ? { skills: arrayToJson(skills) } : {}),
      ...(employmentType !== undefined
        ? { employmentType: arrayToJson(employmentType) }
        : {}),
      ...(startDate ? { startDate: new Date(startDate) } : {}),
      ...(endDate ? { endDate: new Date(endDate) } : {}),
    },
    include: { assignedCsm: { select: { id: true, name: true, email: true, image: true } } },
  });
  return c.json({ data: serialize(updated) });
});

router.delete("/:id", async (c) => {
  const id = c.req.param("id");
  await prisma.client.delete({ where: { id } });
  return c.json({ data: { ok: true } });
});

// Stats / overview for a client
router.get("/:id/overview", async (c) => {
  const id = c.req.param("id");
  const [outreachByStatus, jobsByStatus, recentActivities, totalOutreaches, totalJobs] =
    await Promise.all([
      prisma.outreach.groupBy({
        by: ["status"],
        where: { clientId: id },
        _count: true,
      }),
      prisma.jobMatch.groupBy({
        by: ["status"],
        where: { clientId: id },
        _count: true,
      }),
      prisma.activity.findMany({
        where: { clientId: id },
        orderBy: { createdAt: "desc" },
        take: 20,
        include: { csm: { select: { id: true, name: true, image: true } } },
      }),
      prisma.outreach.count({ where: { clientId: id } }),
      prisma.jobMatch.count({ where: { clientId: id } }),
    ]);

  return c.json({
    data: {
      outreachByStatus: outreachByStatus.map((o) => ({ status: o.status, count: o._count })),
      jobsByStatus: jobsByStatus.map((j) => ({ status: j.status, count: j._count })),
      recentActivities: recentActivities.map((a) => serialize(a)),
      totalOutreaches,
      totalJobs,
    },
  });
});

// CV download endpoint
router.get("/:id/cv/download", async (c) => {
  const client = await prisma.client.findUnique({
    where: { id: c.req.param("id") },
    select: { originalCvUrl: true, fullName: true },
  });

  if (!client?.originalCvUrl) {
    return c.json({ error: { message: "No CV file found", code: "NOT_FOUND" } }, 404);
  }

  const cvDir = process.env.ENVIRONMENT === "production" ? "/data/cvs" : "./data/cvs";
  const filepath = path.join(cvDir, client.originalCvUrl);

  if (!existsSync(filepath)) {
    return c.json({ error: { message: "CV file not found on disk", code: "NOT_FOUND" } }, 404);
  }

  const file = Bun.file(filepath);
  const ext = path.extname(client.originalCvUrl).toLowerCase();
  const contentType =
    ext === ".pdf"
      ? "application/pdf"
      : ext === ".docx"
        ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        : ext === ".doc"
          ? "application/msword"
          : "application/octet-stream";

  const safeName = client.fullName.replace(/[^a-zA-Z0-9]/g, "_");

  return new Response(file.stream(), {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${safeName}_CV${ext}"`,
    },
  });
});

export { router as clientsRouter };
