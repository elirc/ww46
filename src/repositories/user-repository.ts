/**
 * This file owns user lookups used by auth and invite flows.
 * It is called by `src/services/auth-service.ts` and `src/services/invite-service.ts`.
 * It calls Prisma through `src/lib/db.ts`.
 * A junior engineer often reuses a giant `findUnique` with every field selected, which exposes more user data than downstream code needs.
 */
import { prisma, type DatabaseClient } from "@/lib/db";

const userSessionSelect = {
  id: true,
  email: true,
  name: true,
  passwordHash: true,
  platformRole: true,
} as const;

export async function findUserByEmail(email: string, db: DatabaseClient = prisma) {
  return db.user.findUnique({
    where: { email },
    select: userSessionSelect,
  });
}

export async function findUserById(id: string, db: DatabaseClient = prisma) {
  return db.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      name: true,
      platformRole: true,
    },
  });
}

