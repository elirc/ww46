/**
 * This route lists organization members for the current tenant.
 * It is called by `src/components/organizations/member-access-panel.tsx`.
 * It calls the organization access guard and `src/services/membership-service.ts`.
 * A junior engineer often assumes member directories are harmless, but they still expose tenant-owned identity data and need the same scoped guard path.
 */
import { MembershipRole } from "@prisma/client";
import { handleRouteError, ok } from "@/lib/http/api-response";
import { requireOrganizationAccess } from "@/lib/middleware/require-organization-access";
import { listOrganizationMembers } from "@/services/membership-service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ organizationId: string }> },
) {
  try {
    const { organizationId } = await context.params;
    const access = await requireOrganizationAccess({
      organizationId,
      minimumRole: MembershipRole.ORG_MEMBER,
    });
    const members = await listOrganizationMembers({
      organizationId,
      viewerRole: access.effectiveRole,
    });
    return ok(members);
  } catch (error) {
    return handleRouteError(error);
  }
}

