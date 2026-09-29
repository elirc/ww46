/**
 * This route applies project status transitions inside one tenant.
 * It is called by `src/components/projects/project-workspace.tsx`.
 * It calls the organization access guard, status validation schema, and `src/services/project-service.ts`.
 * A junior engineer often updates the project record directly in the route, which skips the centralized transition rule that protects archived projects.
 */
import { MembershipRole } from "@prisma/client";
import { handleRouteError, ok } from "@/lib/http/api-response";
import { requireOrganizationAccess } from "@/lib/middleware/require-organization-access";
import { parseJsonBody } from "@/lib/http/parse-request";
import { updateProjectStatusSchema } from "@/lib/validation/project-schemas";
import { transitionOrganizationProjectStatus } from "@/services/project-service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ organizationId: string; projectId: string }> },
) {
  try {
    const { organizationId, projectId } = await context.params;
    const access = await requireOrganizationAccess({
      organizationId,
      minimumRole: MembershipRole.ORG_ADMIN,
    });
    const input = await parseJsonBody(request, updateProjectStatusSchema);
    const project = await transitionOrganizationProjectStatus({
      organizationId,
      projectId,
      actorUserId: access.sessionUser.id,
      actorRole: access.effectiveRole,
      nextStatus: input.status,
    });
    return ok(project);
  } catch (error) {
    return handleRouteError(error);
  }
}

