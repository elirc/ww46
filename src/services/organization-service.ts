/**
 * This file assembles organization-level read models for the app shell and dashboard.
 * It is called by authenticated app pages and layouts.
 * It calls organization, membership, project, invite, and audit repositories.
 * A junior engineer often lets pages stitch together unrelated repository calls inline, which hides important business boundaries inside UI code.
 */
import { HttpError } from "@/lib/http/http-error";
import { listAuditLogsByOrganization } from "@/repositories/audit-log-repository";
import { countPendingInvitesByOrganization } from "@/repositories/invite-repository";
import {
  findMembership,
  listMembersByOrganization,
} from "@/repositories/membership-repository";
import {
  findOrganizationBySlugForUser,
  listOrganizationsForUser,
} from "@/repositories/organization-repository";
import { countProjectsByOrganization } from "@/repositories/project-repository";

export async function listOrganizationsForAppShell(userId: string) {
  const memberships = await listOrganizationsForUser(userId);

  return memberships.map((membership) => ({
    organizationId: membership.organizationId,
    organizationName: membership.organization.name,
    organizationSlug: membership.organization.slug,
    role: membership.role,
  }));
}

export async function getOrganizationBySlugForUser(input: {
  slug: string;
  userId: string;
}) {
  const membership = await findOrganizationBySlugForUser(input);

  if (!membership) {
    throw new HttpError(404, "Organization not found for this user.");
  }

  return {
    organization: membership.organization,
    membershipRole: membership.role,
  };
}

export async function getOrganizationDashboard(input: {
  organizationId: string;
  userId: string;
}) {
  const membership = await findMembership({
    organizationId: input.organizationId,
    userId: input.userId,
  });

  if (!membership) {
    throw new HttpError(404, "Organization not found for this user.");
  }

  const [projectCount, members, auditLogs] = await Promise.all([
    countProjectsByOrganization(input.organizationId),
    listMembersByOrganization(input.organizationId),
    listAuditLogsByOrganization(input.organizationId),
  ]);

  const pendingInviteCount =
    membership.role === "ORG_ADMIN" || membership.role === "ORG_OWNER"
      ? await countPendingInvitesByOrganization(input.organizationId)
      : null;

  return {
    organization: membership.organization,
    membershipRole: membership.role,
    stats: {
      projectCount,
      memberCount: members.length,
      inviteCount: pendingInviteCount,
    },
    recentAuditLogs: auditLogs,
  };
}
