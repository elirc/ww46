/**
 * This file owns member-list read rules for organization pages.
 * It is called by member API routes and page loaders.
 * It calls membership repositories and role policy helpers.
 * A junior engineer often assumes "read-only" endpoints do not need authorization, but member directories still reveal tenant data.
 */
import { MembershipRole } from "@prisma/client";
import { assertMinimumMembershipRole } from "@/lib/authorization/organization-policy";
import { listMembersByOrganization } from "@/repositories/membership-repository";

export async function listOrganizationMembers(input: {
  organizationId: string;
  viewerRole: MembershipRole;
}) {
  assertMinimumMembershipRole(input.viewerRole, MembershipRole.ORG_MEMBER);
  return listMembersByOrganization(input.organizationId);
}

