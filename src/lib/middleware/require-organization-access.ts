/**
 * This file resolves the authenticated user's organization access context in one place.
 * It is called by tenant-scoped API routes and page loaders.
 * It calls session guards, organization and membership repositories, and centralized role policy helpers.
 * A junior engineer often checks the parent organization but forgets to carry that scoped context into later repository calls, which reopens the tenant boundary.
 */
import { MembershipRole } from "@prisma/client";
import {
  assertMinimumMembershipRole,
  canAcceptPlatformOverride,
} from "@/lib/authorization/organization-policy";
import { HttpError } from "@/lib/http/http-error";
import { requireSession } from "@/lib/middleware/require-session";
import { findMembership } from "@/repositories/membership-repository";
import { findOrganizationById } from "@/repositories/organization-repository";

export async function requireOrganizationAccess(input: {
  organizationId: string;
  minimumRole: MembershipRole;
}) {
  const sessionUser = await requireSession();
  const membership = await findMembership({
    organizationId: input.organizationId,
    userId: sessionUser.id,
  });

  if (membership) {
    assertMinimumMembershipRole(membership.role, input.minimumRole);

    return {
      sessionUser,
      organization: membership.organization,
      effectiveRole: membership.role,
      isPlatformOverride: false,
    };
  }

  if (canAcceptPlatformOverride(sessionUser.platformRole)) {
    const organization = await findOrganizationById(input.organizationId);

    if (!organization) {
      throw new HttpError(404, "Organization not found.");
    }

    // ⚠️ SENIOR NOTE: Platform admins still pass a concrete organization ID downstream; the override must never remove tenant scoping from repository queries.
    return {
      sessionUser,
      organization,
      effectiveRole: MembershipRole.ORG_OWNER,
      isPlatformOverride: true,
    };
  }

  // We return 404 instead of 403 here to avoid leaking whether another tenant exists.
  throw new HttpError(404, "Organization not found.");
}
