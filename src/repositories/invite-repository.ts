/**
 * This file owns invite persistence for tenant member onboarding.
 * It is called by `src/services/invite-service.ts`.
 * It calls Prisma through `src/lib/db.ts`.
 * A junior engineer often queries invites by email alone during acceptance, which can join the wrong tenant if the same email has multiple pending invites.
 */
import { InviteStatus, type MembershipRole } from "@prisma/client";
import { prisma, type DatabaseClient } from "@/lib/db";

export async function listInvitesByOrganization(
  organizationId: string,
  db: DatabaseClient = prisma,
) {
  return db.invite.findMany({
    where: {
      // Tenant boundary: invite reads stay scoped to one organization even for platform admins.
      organizationId,
    },
    include: {
      invitedByUser: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      acceptedByUser: {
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
  });
}

export async function countPendingInvitesByOrganization(
  organizationId: string,
  db: DatabaseClient = prisma,
) {
  return db.invite.count({
    where: {
      organizationId,
      status: InviteStatus.PENDING,
    },
  });
}

export async function findPendingInviteByEmail(
  input: { organizationId: string; email: string },
  db: DatabaseClient = prisma,
) {
  return db.invite.findFirst({
    where: {
      organizationId: input.organizationId,
      email: input.email,
      status: InviteStatus.PENDING,
    },
  });
}

export async function findInviteByIdScoped(
  input: { organizationId: string; inviteId: string },
  db: DatabaseClient = prisma,
) {
  return db.invite.findFirst({
    where: {
      // Tenant boundary: invite ID alone is never trusted; the organization filter prevents cross-tenant lookups.
      id: input.inviteId,
      organizationId: input.organizationId,
    },
    include: {
      organization: true,
      invitedByUser: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  });
}

export async function createInvite(
  input: {
    organizationId: string;
    email: string;
    role: MembershipRole;
    token: string;
    invitedByUserId: string;
    expiresAt: Date;
  },
  db: DatabaseClient = prisma,
) {
  return db.invite.create({
    data: input,
  });
}

export async function updateInviteStatus(
  input: {
    organizationId: string;
    inviteId: string;
    status: InviteStatus;
    acceptedByUserId?: string;
    acceptedAt?: Date;
  },
  db: DatabaseClient = prisma,
) {
  return db.invite.updateMany({
    where: {
      id: input.inviteId,
      // Tenant boundary: even updates stay scoped to the owning organization so an ID alone is never enough to mutate invite state.
      organizationId: input.organizationId,
    },
    data: {
      status: input.status,
      acceptedByUserId: input.acceptedByUserId,
      acceptedAt: input.acceptedAt,
      updatedAt: new Date(),
    },
  });
}
