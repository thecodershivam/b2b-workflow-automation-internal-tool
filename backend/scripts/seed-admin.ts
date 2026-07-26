import { prisma } from "../src/prisma";
import { auth } from "../src/auth";

// Seeds (or resets) the first admin account.
//
// Credentials are read from the environment so that no real password ever
// lives in source control. For local development the default email below is a
// throwaway value — always set ADMIN_EMAIL / ADMIN_PASSWORD explicitly before
// running this against anything other than a local dev database.
//
//   ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='<strong-password>' \
//     bun run scripts/seed-admin.ts

async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL ?? "admin@example.com";
  const password = process.env.ADMIN_PASSWORD ?? "";
  const name = process.env.ADMIN_NAME ?? "Admin";

  if (!password) {
    console.error("ADMIN_PASSWORD is required. Example:");
    console.error(
      "  ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='<strong-password>' bun run scripts/seed-admin.ts"
    );
    process.exit(1);
  }

  if (password.length < 12) {
    console.error("ADMIN_PASSWORD must be at least 12 characters.");
    process.exit(1);
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    const ctx = await auth.$context;
    const hashedPassword = await ctx.password.hash(password);
    await prisma.account.updateMany({
      where: { userId: existing.id, providerId: "credential" },
      data: { password: hashedPassword },
    });
    await prisma.user.update({ where: { email }, data: { role: "admin" } });
    console.log(`Reset password and confirmed admin role for ${email}`);
  } else {
    await auth.api.signUpEmail({
      body: { name, email, password },
    });
    await prisma.user.update({ where: { email }, data: { role: "admin" } });
    console.log(`Created admin user: ${email}`);
  }

  process.exit(0);
}

seedAdmin().catch(console.error);
