/**
 * This file centralizes role checks so permission rules stay reviewable and consistent.
 * It is called by guard utilities and service-layer business rules.
 * It calls `src/lib/http/http-error.ts` when a permission rule fails.
 * A junior engineer often hard-codes role strings in routes or components, which makes the real authorization policy impossible to audit.
 */
import { MembershipRole, PlatformRole, ProjectStatus } from "@prisma/client";
import { HttpError } from "@/lib/http/http-error";

const membershipRank: Record<MembershipRole, number> = {
  ORG_MEMBER: 1,
  ORG_ADMIN: 2,
  ORG_OWNER: 3,
};

export function hasMinimumMembershipRole(
  currentRole: MembershipRole,
  requiredRole: MembershipRole,
) {
  return membershipRank[currentRole] >= membershipRank[requiredRole];
}

export function assertMinimumMembershipRole(
  currentRole: MembershipRole,
  requiredRole: MembershipRole,
) {
  if (!hasMinimumMembershipRole(currentRole, requiredRole)) {
    throw new HttpError(403, "You do not have permission to perform this action.");
  }
}

export function canManageInvites(role: MembershipRole) {
  return hasMinimumMembershipRole(role, MembershipRole.ORG_ADMIN);
}

export function canManageProjects(role: MembershipRole) {
  return hasMinimumMembershipRole(role, MembershipRole.ORG_ADMIN);
}

export function canViewOrganization(role: MembershipRole) {
  return hasMinimumMembershipRole(role, MembershipRole.ORG_MEMBER);
}

export function canAcceptPlatformOverride(platformRole: PlatformRole) {
  return platformRole === PlatformRole.PLATFORM_ADMIN;
}

export function assertValidProjectStatusTransition(
  currentStatus: ProjectStatus,
  nextStatus: ProjectStatus,
) {
  if (currentStatus === ProjectStatus.ARCHIVED && nextStatus !== ProjectStatus.ARCHIVED) {
    // ⚠️ SENIOR NOTE: Archived records are often treated as immutable in downstream systems; allowing silent reactivation later can violate audit expectations.
    throw new HttpError(409, "Archived projects cannot transition back to an active state.");
  }
}

