/**
 * This file owns every database query for tenant-owned projects.
 * It is called by `src/services/project-service.ts` and dashboard builders.
 * It calls Prisma through `src/lib/db.ts`.
 * A junior engineer often fetches a project by `id` only and assumes IDs are enough; in a multi-tenant system the organization filter is part of the identity boundary.
 */
import { ProjectStatus } from "@prisma/client";
import { prisma, type DatabaseClient } from "@/lib/db";

export async function listProjectsByOrganization(
  organizationId: string,
  db: DatabaseClient = prisma,
) {
  return db.project.findMany({
    where: {
      // Tenant boundary: project lists must always include the owning organization ID.
      organizationId,
    },
    orderBy: [{ updatedAt: "desc" }, { name: "asc" }],
  });
}

export async function countProjectsByOrganization(
  organizationId: string,
  db: DatabaseClient = prisma,
) {
  return db.project.count({
    where: {
      // Tenant boundary: aggregate counts are also tenant data and must stay scoped.
      organizationId,
    },
  });
}

export async function findProjectByIdScoped(
  input: { organizationId: string; projectId: string },
  db: DatabaseClient = prisma,
) {
  return db.project.findFirst({
    where: {
      id: input.projectId,
      // Tenant boundary: a scoped project lookup prevents ID-based cross-tenant data access.
      organizationId: input.organizationId,
    },
  });
}

export async function createProject(
  input: {
    organizationId: string;
    name: string;
    code: string;
    description: string;
  },
  db: DatabaseClient = prisma,
) {
  return db.project.create({
    data: input,
  });
}

export async function updateProjectStatus(
  input: {
    organizationId: string;
    projectId: string;
    status: ProjectStatus;
  },
  db: DatabaseClient = prisma,
) {
  return db.project.updateMany({
    where: {
      id: input.projectId,
      // Tenant boundary: project mutations must carry the organization ID just like reads do.
      organizationId: input.organizationId,
    },
    data: {
      status: input.status,
    },
  });
}
