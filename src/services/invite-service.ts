/**
 * This file owns invite creation, listing, and acceptance workflows.
 * It is called by invite API routes.
 * It calls invite, membership, audit, and user repositories plus centralized role policy helpers.
 * A junior engineer often puts acceptance logic directly in the route, which makes it easy to miss transaction boundaries or duplicate membership checks.
 */
import { InviteStatus, MembershipRole } from "@prisma/client";
import { randomBytes } from "node:crypto";
import {
  assertMinimumMembershipRole,
  canManageInvites,
} from "@/lib/authorization/organization-policy";
import { prisma } from "@/lib/db";
import { HttpError } from "@/lib/http/http-error";
import { createAuditLog } from "@/repositories/audit-log-repository";
import {
  createInvite,
  findInviteByIdScoped,
  findPendingInviteByEmail,
  listInvitesByOrganization,
  updateInviteStatus,
} from "@/repositories/invite-repository";
import {
  createMembership,
  findMembership,
} from "@/repositories/membership-repository";
import { findUserByEmail, findUserById } from "@/repositories/user-repository";

function buildInviteToken() {
  return randomBytes(24).toString("hex");
}

export async function listOrganizationInvites(input: {
  organizationId: string;
  viewerRole: MembershipRole;
}) {
  assertMinimumMembershipRole(input.viewerRole, MembershipRole.ORG_ADMIN);
  return listInvitesByOrganization(input.organizationId);
}

export async function createOrganizationInvite(input: {
  organizationId: string;
  actorUserId: string;
  actorRole: MembershipRole;
  email: string;
  role: MembershipRole;
}) {
  if (!canManageInvites(input.actorRole)) {
    throw new HttpError(403, "Only organization admins can invite members.");
  }

  const existingPendingInvite = await findPendingInviteByEmail({
    organizationId: input.organizationId,
    email: input.email,
  });

  if (existingPendingInvite) {
    throw new HttpError(409, "A pending invite already exists for that email.");
  }

  const existingUser = await findUserByEmail(input.email);

  if (existingUser) {
    const existingMembership = await findMembership({
      organizationId: input.organizationId,
      userId: existingUser.id,
    });

    if (existingMembership) {
      throw new HttpError(409, "That user is already a member of this organization.");
    }
  }

  return prisma.$transaction(async (tx) => {
    const invite = await createInvite(
      {
        organizationId: input.organizationId,
        email: input.email,
        role: input.role,
        token: buildInviteToken(),
        invitedByUserId: input.actorUserId,
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
      },
      tx,
    );

    await createAuditLog(
      {
        organizationId: input.organizationId,
        actorUserId: input.actorUserId,
        action: "invite.created",
        targetType: "Invite",
        targetId: invite.id,
        metadata: {
          email: invite.email,
          role: invite.role,
        },
      },
      tx,
    );

    return invite;
  });
}

export async function acceptOrganizationInvite(input: {
  organizationId: string;
  inviteId: string;
  actorUserId: string;
}) {
  const actor = await findUserById(input.actorUserId);

  if (!actor) {
    throw new HttpError(401, "You must sign in first.");
  }

  const invite = await findInviteByIdScoped({
    organizationId: input.organizationId,
    inviteId: input.inviteId,
  });

  if (!invite) {
    throw new HttpError(404, "Invite not found.");
  }

  if (invite.status !== InviteStatus.PENDING) {
    throw new HttpError(409, "Only pending invites can be accepted.");
  }

  if (invite.expiresAt <= new Date()) {
    throw new HttpError(409, "This invite has expired.");
  }

  if (invite.email !== actor.email) {
    throw new HttpError(403, "This invite belongs to a different email address.");
  }

  const existingMembership = await findMembership({
    organizationId: input.organizationId,
    userId: input.actorUserId,
  });

  if (existingMembership) {
    throw new HttpError(409, "You are already a member of this organization.");
  }

  return prisma.$transaction(async (tx) => {
    const membership = await createMembership(
      {
        organizationId: input.organizationId,
        userId: input.actorUserId,
        role: invite.role,
      },
      tx,
    );

    await updateInviteStatus(
      {
        organizationId: input.organizationId,
        inviteId: invite.id,
        status: InviteStatus.ACCEPTED,
        acceptedByUserId: input.actorUserId,
        acceptedAt: new Date(),
      },
      tx,
    );

    await createAuditLog(
      {
        organizationId: input.organizationId,
        actorUserId: input.actorUserId,
        action: "invite.accepted",
        targetType: "Invite",
        targetId: invite.id,
        metadata: {
          role: invite.role,
          email: invite.email,
        },
      },
      tx,
    );

    return membership;
  });
}
