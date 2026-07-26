import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import nodemailer from "nodemailer";
import { prisma } from "../prisma";
import { serialize } from "../lib/serialize";
import { type AppEnv } from "../lib/middleware";
import { CreateClientGmailSchema, UpdateClientGmailSchema } from "../types";

const router = new Hono<AppEnv>();

const MASKED_PASSWORD = "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022";

// GET / - List Gmail accounts for a client (password always masked)
router.get("/", async (c) => {
  const clientId = c.req.query("clientId");
  if (!clientId) {
    return c.json(
      { error: { message: "clientId query param is required", code: "BAD_REQUEST" } },
      400
    );
  }

  const gmails = await prisma.clientGmail.findMany({
    where: { clientId },
    orderBy: { createdAt: "desc" },
  });

  return c.json({
    data: gmails.map((g) => ({
      ...serialize(g),
      appPassword: MASKED_PASSWORD,
    })),
  });
});

// POST / - Add a new Gmail account
router.post("/", zValidator("json", CreateClientGmailSchema), async (c) => {
  const data = c.req.valid("json");

  // Check if client exists
  const client = await prisma.client.findUnique({ where: { id: data.clientId } });
  if (!client) {
    return c.json(
      { error: { message: "Client not found", code: "NOT_FOUND" } },
      404
    );
  }

  // Check for duplicate email on this client
  const existing = await prisma.clientGmail.findUnique({
    where: { clientId_email: { clientId: data.clientId, email: data.email } },
  });
  if (existing) {
    return c.json(
      { error: { message: "This Gmail is already added for this client", code: "DUPLICATE" } },
      409
    );
  }

  // If this is the first Gmail for the client, auto-set isDefault
  const count = await prisma.clientGmail.count({ where: { clientId: data.clientId } });
  const isDefault = count === 0;

  const gmail = await prisma.clientGmail.create({
    data: {
      clientId: data.clientId,
      email: data.email,
      appPassword: data.appPassword,
      label: data.label ?? null,
      isDefault,
    },
  });

  return c.json({
    data: {
      ...serialize(gmail),
      appPassword: MASKED_PASSWORD,
    },
  });
});

// POST /:id/test - Test SMTP connection
router.post("/:id/test", async (c) => {
  const id = c.req.param("id");

  const gmail = await prisma.clientGmail.findUnique({ where: { id } });
  if (!gmail) {
    return c.json(
      { error: { message: "Gmail account not found", code: "NOT_FOUND" } },
      404
    );
  }

  try {
    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      auth: { user: gmail.email, pass: gmail.appPassword },
    });

    await transporter.verify();

    // Mark as verified
    await prisma.clientGmail.update({
      where: { id },
      data: { verifiedAt: new Date() },
    });

    return c.json({ data: { verified: true } });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "SMTP verification failed";
    return c.json(
      { error: { message, code: "SMTP_ERROR" } },
      400
    );
  }
});

// PATCH /:id - Update label or set as default
router.patch("/:id", zValidator("json", UpdateClientGmailSchema), async (c) => {
  const id = c.req.param("id");
  const data = c.req.valid("json");

  const gmail = await prisma.clientGmail.findUnique({ where: { id } });
  if (!gmail) {
    return c.json(
      { error: { message: "Gmail account not found", code: "NOT_FOUND" } },
      404
    );
  }

  // If setting as default, unset all other defaults for that client first
  if (data.isDefault === true) {
    await prisma.clientGmail.updateMany({
      where: { clientId: gmail.clientId, isDefault: true },
      data: { isDefault: false },
    });
  }

  const updated = await prisma.clientGmail.update({
    where: { id },
    data: {
      ...(data.label !== undefined ? { label: data.label } : {}),
      ...(data.isDefault !== undefined ? { isDefault: data.isDefault } : {}),
    },
  });

  return c.json({
    data: {
      ...serialize(updated),
      appPassword: MASKED_PASSWORD,
    },
  });
});

// DELETE /:id - Delete a Gmail account
router.delete("/:id", async (c) => {
  const id = c.req.param("id");

  const gmail = await prisma.clientGmail.findUnique({ where: { id } });
  if (!gmail) {
    return c.json(
      { error: { message: "Gmail account not found", code: "NOT_FOUND" } },
      404
    );
  }

  await prisma.clientGmail.delete({ where: { id } });

  // If the deleted one was the default, promote the first remaining Gmail
  if (gmail.isDefault) {
    const nextGmail = await prisma.clientGmail.findFirst({
      where: { clientId: gmail.clientId },
      orderBy: { createdAt: "asc" },
    });
    if (nextGmail) {
      await prisma.clientGmail.update({
        where: { id: nextGmail.id },
        data: { isDefault: true },
      });
    }
  }

  return c.json({ data: { deleted: true } });
});

export { router as gmailRouter };
