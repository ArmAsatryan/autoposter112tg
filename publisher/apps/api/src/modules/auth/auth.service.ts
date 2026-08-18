import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@publisher/database";
import { AppError, UnauthorizedError, type PublicUser } from "@publisher/shared";
import { loadConfig } from "@publisher/config";

const emailSchema = z
  .string()
  .trim()
  .max(255)
  .transform((value) => value.toLowerCase())
  .pipe(z.string().email());

export const registerSchema = z.object({
  email: emailSchema,
  password: z.string().min(8).max(100),
  name: z.string().min(1).max(120).trim(),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1),
});

export function toPublicUser(user: { id: string; email: string; name: string; createdAt: Date }): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function registerUser(input: z.infer<typeof registerSchema>): Promise<PublicUser> {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    throw new AppError({ code: "VALIDATION_FAILED", message: "An account with this email already exists", status: 409 });
  }

  const config = loadConfig();
  const passwordHash = await bcrypt.hash(input.password, config.BCRYPT_ROUNDS);
  const user = await prisma.user.create({
    data: { email: input.email, name: input.name, passwordHash },
  });
  return toPublicUser(user);
}

export async function loginUser(input: z.infer<typeof loginSchema>): Promise<PublicUser> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user) {
    throw new UnauthorizedError("Invalid email or password");
  }
  const matches = await bcrypt.compare(input.password, user.passwordHash);
  if (!matches) {
    throw new UnauthorizedError("Invalid email or password");
  }
  return toPublicUser(user);
}

export async function getUserById(id: string): Promise<PublicUser | null> {
  const user = await prisma.user.findUnique({ where: { id } });
  return user ? toPublicUser(user) : null;
}
