/**
 * This route lists and creates organization invites inside a tenant boundary.
 * It is called by `src/components/organizations/member-access-panel.tsx`.
 * It calls organization access guards, invite schemas, and `src/services/invite-service.ts`.
 * A junior engineer often mixes list and create logic without guarding both branches equally; here each method goes through the same scoped access helper first.
 */
import { MembershipRole } from "@prisma/client";
import { created, handleRouteError, ok } from "@/lib/http/api-response";
import { requireOrganizationAccess } from "@/lib/middleware/require-organization-access";
import { parseJsonBody } from "@/lib/http/parse-request";
import { createInviteSchema } from "@/lib/validation/invite-schemas";
import {
  createOrganizationInvite,
  listOrganizationInvites,
} from "@/services/invite-service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ organizationId: string }> },
) {
  try {
    const { organizationId } = await context.params;
    const access = await requireOrganizationAccess({
      organizationId,
      minimumRole: MembershipRole.ORG_ADMIN,
    });
    const invites = await listOrganizationInvites({
      organizationId,
      viewerRole: access.effectiveRole,
    });
    return ok(invites);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ organizationId: string }> },
) {
  try {
    const { organizationId } = await context.params;
    const access = await requireOrganizationAccess({
      organizationId,
      minimumRole: MembershipRole.ORG_ADMIN,
    });
    const input = await parseJsonBody(request, createInviteSchema);
    const invite = await createOrganizationInvite({
      organizationId,
      actorUserId: access.sessionUser.id,
      actorRole: access.effectiveRole,
      email: input.email,
      role: input.role,
    });
    return created(invite);
  } catch (error) {
    return handleRouteError(error);
  }
}

