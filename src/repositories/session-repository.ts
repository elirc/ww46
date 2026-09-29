/**
 * This file owns session persistence and lookup logic.
 * It is called by `src/services/auth-service.ts`.
 * It calls Prisma through `src/lib/db.ts`.
 * A junior engineer often forgets to filter out expired or revoked sessions in the repository itself, which leaks invalid sessions into every caller.
 */
import { prisma, type DatabaseClient } from "@/lib/db";

export async function createSession(
  input: { tokenHash: string; userId: string; expiresAt: Date },
  db: DatabaseClient = prisma,
) {
  return db.session.create({
    data: input,
  });
}

export async function findValidSessionByTokenHash(
  tokenHash: string,
  db: DatabaseClient = prisma,
) {
  return db.session.findFirst({
    where: {
      tokenHash,
      revokedAt: null,
      expiresAt: {
        gt: new Date(),
      },
    },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          platformRole: true,
        },
      },
    },
  });
}

export async function revokeSessionByTokenHash(
  tokenHash: string,
  db: DatabaseClient = prisma,
) {
  return db.session.updateMany({
    where: {
      tokenHash,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });
}

