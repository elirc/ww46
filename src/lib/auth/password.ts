/**
 * This file centralizes password hashing and verification for local email/password sign-in.
 * It is called by `prisma/seed.ts` and `src/services/auth-service.ts`.
 * It calls `bcryptjs`.
 * A junior engineer often compares raw passwords directly or uses inconsistent hash settings across seed and runtime code.
 */
import { hash, compare } from "bcryptjs";

const PASSWORD_SALT_ROUNDS = 10;

export function hashPassword(password: string) {
  return hash(password, PASSWORD_SALT_ROUNDS);
}

export function verifyPassword(password: string, passwordHash: string) {
  return compare(password, passwordHash);
}

