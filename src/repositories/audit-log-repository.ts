/**
 * This file owns append-only audit log writes and reads.
 * It is called by invite, project, and organization services.
 * It calls Prisma through `src/lib/db.ts`.
 * A junior engineer often treats audit logs like optional analytics; here they are part of the operational history for security-sensitive changes.
 */
import { prisma, type DatabaseClient } from "@/lib/db";

export async function createAuditLog(
  input: {
    organizationId?: string | null;
    actorUserId: string;
    action: string;
    targetType: string;
    targetId: string;
    metadata?: Record<string, unknown>;
  },
  db: DatabaseClient = prisma,
) {
  return db.auditLog.create({
    data: {
      ...input,
      metadata: input.metadata ? JSON.stringify(input.metadata) : null,
    },
  });
}

export async function listAuditLogsByOrganization(
  organizationId: string,
  db: DatabaseClient = prisma,
) {
  return db.auditLog.findMany({
    where: {
      // Tenant boundary: audit trails for one organization must never mix with another organization's history.
      organizationId,
    },
    include: {
      actorUser: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
    take: 8,
  });
}
