import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { prisma } from "../prisma";
import { serialize } from "../lib/serialize";
import { requireAuth, requireAdmin, type AppEnv } from "../lib/middleware";
import { auth } from "../auth";
import { backfillAppliedJobs } from "../lib/backfillApplied";

const router = new Hono<AppEnv>();

// List CSMs (admins see all, CSMs see only themselves)
router.get("/", async (c) => {
  const currentUser = c.get("user");
  const isAdmin = (currentUser as any)?.role === "admin";

  const users = await prisma.user.findMany({
    where: isAdmin ? {} : { id: currentUser?.id ?? "" },
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
      role: true,
      createdAt: true,
      _count: { select: { assignedClients: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  return c.json({
    data: users.map((u) => ({
      ...serialize(u),
      clientCount: u._count.assignedClients,
    })),
  });
});

// Get current user
router.get("/me", async (c) => {
  const user = c.get("user")!;
  const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
  return c.json({ data: serialize(dbUser) });
});

// Create CSM (admin only)
router.post(
  "/",
  requireAdmin,
  zValidator(
    "json",
    z.object({
      name: z.string().min(1),
      email: z.string().email(),
      password: z.string().min(6),
    })
  ),
  async (c) => {
    const { name, email, password } = c.req.valid("json");

    // Check if email already exists
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return c.json(
        { error: { message: "Email already registered", code: "CONFLICT" } },
        409
      );
    }

    // Use Better Auth's signUp API
    const result = await auth.api.signUpEmail({
      body: { name, email, password },
    });

    if (!result) {
      return c.json(
        { error: { message: "Failed to create user", code: "INTERNAL" } },
        500
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });
    return c.json({ data: serialize(user) });
  }
);

// Update user (admin only)
router.patch(
  "/:id",
  requireAdmin,
  zValidator(
    "json",
    z.object({
      name: z.string().min(1).optional(),
      role: z.enum(["admin", "csm"]).optional(),
    })
  ),
  async (c) => {
    const id = c.req.param("id");
    const body = c.req.valid("json");
    const user = await prisma.user.update({ where: { id }, data: body });
    return c.json({ data: serialize(user) });
  }
);

// Delete user (admin only)
router.delete("/:id", requireAdmin, async (c) => {
  const id = c.req.param("id");
  const me = c.get("user")!;
  if (id === me.id) {
    return c.json(
      { error: { message: "Cannot delete yourself", code: "BAD_REQUEST" } },
      400
    );
  }

  // Unassign clients first
  await prisma.client.updateMany({
    where: { assignedCsmId: id },
    data: { assignedCsmId: null },
  });

  // Delete sessions and accounts
  await prisma.session.deleteMany({ where: { userId: id } });
  await prisma.account.deleteMany({ where: { userId: id } });
  await prisma.user.delete({ where: { id } });

  return c.json({ data: { ok: true } });
});

// One-time migration: mark past sent-email jobs as "applied"
router.post("/backfill-applied", requireAdmin, async (c) => {
  const result = await backfillAppliedJobs();
  return c.json({ data: result });
});

// Reset password (admin only)
router.post(
  "/:id/reset-password",
  requireAdmin,
  zValidator(
    "json",
    z.object({
      password: z.string().min(6),
    })
  ),
  async (c) => {
    const id = c.req.param("id");
    const { password } = c.req.valid("json");

    // Better Auth stores passwords in Account table with providerId "credential"
    // We need to hash the password and update it
    const ctx = await auth.$context;
    const hashedPassword = await ctx.password.hash(password);

    await prisma.account.updateMany({
      where: { userId: id, providerId: "credential" },
      data: { password: hashedPassword },
    });

    return c.json({ data: { ok: true } });
  }
);

export { router as usersRouter };
