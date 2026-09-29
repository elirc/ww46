/**
 * This file owns organization reads that are safe to compose from guards and page loaders.
 * It is called by `src/services/organization-service.ts` and `src/lib/middleware/require-organization-access.ts`.
 * It calls Prisma through `src/lib/db.ts`.
 * A junior engineer often fetches organizations first and filters memberships in memory, which turns authorization into a data-leak footgun.
 */
import { prisma, type DatabaseClient } from "@/lib/db";

export async function listOrganizationsForUser(
  userId: string,
  db: DatabaseClient = prisma,
) {
  return db.membership.findMany({
    where: { userId },
    include: {
      organization: true,
    },
    orderBy: {
      organization: {
        name: "asc",
      },
    },
  });
}

export async function findOrganizationById(
  organizationId: string,
  db: DatabaseClient = prisma,
) {
  return db.organization.findUnique({
    where: { id: organizationId },
  });
}

export async function findOrganizationBySlugForUser(
  input: { slug: string; userId: string },
  db: DatabaseClient = prisma,
) {
  return db.membership.findFirst({
    where: {
      userId: input.userId,
      organization: {
        slug: input.slug,
      },
    },
    include: {
      organization: true,
    },
  });
}

