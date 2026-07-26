import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { prisma } from "../prisma";
import { serialize } from "../lib/serialize";
import type { AppEnv } from "../lib/middleware";
import { parseCadenceSteps } from "../lib/cadences";
import {
  EnrollCadenceSchema,
  UpdateCadenceEnrollmentSchema,
  UpdateCadenceTouchSchema,
} from "../types";

const router = new Hono<AppEnv>();

// List cadence templates available to a client (built-ins + client-specific).
router.get("/", async (c) => {
  const clientId = c.req.query("clientId");
  const cadences = await prisma.cadence.findMany({
    where: {
      OR: [
        { clientId: null },
        ...(clientId ? [{ clientId }] : []),
      ],
    },
    orderBy: [{ isBuiltIn: "desc" }, { name: "asc" }],
  });
  return c.json({
    data: cadences.map((cd) => ({
      ...serialize(cd),
      steps: parseCadenceSteps(cd.steps),
    })),
  });
});

router.get("/:id", async (c) => {
  const id = c.req.param("id");
  const cadence = await prisma.cadence.findUnique({ where: { id } });
  if (!cadence) {
    return c.json(
      { error: { message: "Cadence not found", code: "NOT_FOUND" } },
      404,
    );
  }
  return c.json({
    data: { ...serialize(cadence), steps: parseCadenceSteps(cadence.steps) },
  });
});

// List enrollments for a client (powers the "touches due today" panel).
router.get("/enrollments/by-client/:clientId", async (c) => {
  const clientId = c.req.param("clientId");
  const enrollments = await prisma.cadenceEnrollment.findMany({
    where: { clientId, status: "active" },
    include: {
      cadence: { select: { id: true, name: true, audience: true } },
      touches: {
        where: { status: "pending" },
        orderBy: { scheduledFor: "asc" },
      },
    },
  });
  return c.json({ data: enrollments.map((e) => serialize(e)) });
});

router.get("/enrollments/:id", async (c) => {
  const id = c.req.param("id");
  const enrollment = await prisma.cadenceEnrollment.findUnique({
    where: { id },
    include: {
      cadence: true,
      touches: { orderBy: { stepNumber: "asc" } },
    },
  });
  if (!enrollment) {
    return c.json(
      { error: { message: "Enrollment not found", code: "NOT_FOUND" } },
      404,
    );
  }
  return c.json({
    data: {
      ...serialize(enrollment),
      cadence: {
        ...serialize(enrollment.cadence),
        steps: parseCadenceSteps(enrollment.cadence.steps),
      },
    },
  });
});

// Apply a cadence to a client. Phase 0: enrollments attach directly to a
// client (campaign coupling removed). Phase 3 will attach them to a job.
router.post(
  "/enrollments",
  zValidator("json", EnrollCadenceSchema),
  async (c) => {
    const input = c.req.valid("json");

    const cadence = await prisma.cadence.findUnique({
      where: { id: input.cadenceId },
    });
    if (!cadence) {
      return c.json(
        { error: { message: "Cadence not found", code: "NOT_FOUND" } },
        404,
      );
    }
    const client = await prisma.client.findUnique({
      where: { id: input.clientId },
      select: { id: true, fullName: true },
    });
    if (!client) {
      return c.json(
        { error: { message: "Client not found", code: "NOT_FOUND" } },
        404,
      );
    }

    const startedAt = input.startDate ? new Date(input.startDate) : new Date();
    const steps = parseCadenceSteps(cadence.steps);

    const enrollment = await prisma.cadenceEnrollment.create({
      data: {
        cadenceId: cadence.id,
        clientId: client.id,
        startedAt,
        status: "active",
        touches: {
          create: steps.map((step) => ({
            stepNumber: step.stepNumber,
            channel: step.channel,
            subjectTemplate: step.subjectTemplate ?? null,
            bodyTemplate: step.bodyTemplate,
            scheduledFor: new Date(
              startedAt.getTime() + step.dayOffset * 24 * 60 * 60 * 1000,
            ),
          })),
        },
      },
      include: {
        cadence: true,
        touches: { orderBy: { stepNumber: "asc" } },
      },
    });

    await prisma.activity.create({
      data: {
        clientId: client.id,
        csmId: c.get("user")?.id,
        type: "cadence_applied",
        title: `Applied "${cadence.name}"`,
        description: `${steps.length}-touch cadence starting ${startedAt.toDateString()}`,
      },
    });

    return c.json({
      data: {
        ...serialize(enrollment),
        cadence: {
          ...serialize(enrollment.cadence),
          steps,
        },
      },
    });
  },
);

router.patch(
  "/enrollments/:id",
  zValidator("json", UpdateCadenceEnrollmentSchema),
  async (c) => {
    const id = c.req.param("id");
    const input = c.req.valid("json");
    const updated = await prisma.cadenceEnrollment.update({
      where: { id },
      data: {
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
    });
    return c.json({ data: serialize(updated) });
  },
);

router.delete("/enrollments/:id", async (c) => {
  const id = c.req.param("id");
  await prisma.cadenceEnrollment.delete({ where: { id } });
  return c.json({ data: { ok: true } });
});

// Touch-level mutation: mark sent / skipped / replied, edit notes, reschedule.
router.patch(
  "/touches/:id",
  zValidator("json", UpdateCadenceTouchSchema),
  async (c) => {
    const id = c.req.param("id");
    const input = c.req.valid("json");

    const data: Record<string, unknown> = {};
    if (input.status !== undefined) {
      data.status = input.status;
      if (input.status === "sent" || input.status === "replied") {
        data.sentAt = new Date();
      }
    }
    if (input.notes !== undefined) data.notes = input.notes || null;
    if (input.scheduledFor !== undefined) data.scheduledFor = new Date(input.scheduledFor);

    const updated = await prisma.cadenceTouch.update({
      where: { id },
      data,
    });

    // Auto-complete enrollment when all touches are no longer pending.
    if (input.status === "sent" || input.status === "skipped" || input.status === "replied") {
      const pendingCount = await prisma.cadenceTouch.count({
        where: { enrollmentId: updated.enrollmentId, status: "pending" },
      });
      if (pendingCount === 0) {
        await prisma.cadenceEnrollment.update({
          where: { id: updated.enrollmentId },
          data: { status: "completed" },
        });
      }
    }

    return c.json({ data: serialize(updated) });
  },
);

export { router as cadencesRouter };
