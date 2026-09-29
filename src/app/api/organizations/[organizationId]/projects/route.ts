/**
 * This route lists and creates projects for one organization.
 * It is called by `src/components/projects/project-workspace.tsx`.
 * It calls the organization access guard, project schemas, and `src/services/project-service.ts`.
 * A junior engineer often validates after authorization or vice versa inconsistently; here the route consistently resolves tenant access first, then validates, then calls the service.
 */
import { MembershipRole } from "@prisma/client";
import { created, handleRouteError, ok } from "@/lib/http/api-response";
import { requireOrganizationAccess } from "@/lib/middleware/require-organization-access";
import { parseJsonBody } from "@/lib/http/parse-request";
import { createProjectSchema } from "@/lib/validation/project-schemas";
import {
  createOrganizationProject,
  listOrganizationProjects,
} from "@/services/project-service";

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
    const projects = await listOrganizationProjects({
      organizationId,
      viewerRole: access.effectiveRole,
    });
    return ok(projects);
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
    const input = await parseJsonBody(request, createProjectSchema);
    const project = await createOrganizationProject({
      organizationId,
      actorUserId: access.sessionUser.id,
      actorRole: access.effectiveRole,
      name: input.name,
      code: input.code,
      description: input.description,
    });
    return created(project);
  } catch (error) {
    return handleRouteError(error);
  }
}

