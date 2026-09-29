/**
 * This file owns organization membership lookups and writes.
 * It is called by organization guards and invite services.
 * It calls Prisma through `src/lib/db.ts`.
 * A junior engineer often looks up a membership by user alone and forgets the organization filter, which is a classic cross-tenant leak.
 */
import { prisma, type DatabaseClient } from "@/lib/db";

export async function findMembership(
  input: { organizationId: string; userId: string },
  db: DatabaseClient = prisma,
) {
  return db.membership.findUnique({
    where: {
      organizationId_userId: input,
    },
    include: {
      organization: true,
      user: {
        select: {
          id: true,
          email: true,
          name: true,
        },
      },
    },
  });
}

export async function listMembersByOrganization(
  organizationId: string,
  db: DatabaseClient = prisma,
) {
  return db.membership.findMany({
    where: {
      // Tenant boundary: memberships must always be read through the owning organization.
      organizationId,
    },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          name: true,
        },
      },
    },
    orderBy: [
      { role: "asc" },
      { user: { name: "asc" } },
    ],
  });
}

export async function createMembership(
  input: { organizationId: string; userId: string; role: import("@prisma/client").MembershipRole },
  db: DatabaseClient = prisma,
) {
  return db.membership.create({
    data: input,
  });
}

