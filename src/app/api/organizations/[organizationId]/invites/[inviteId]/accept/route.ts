/**
 * This route accepts a pending invite for the signed-in user.
 * It is called by future acceptance flows and by tests covering invite state transitions.
 * It calls the session guard and `src/services/invite-service.ts`.
 * A junior engineer often trusts the invite URL alone; this route still verifies the signed-in user's email against the stored invite before creating membership.
 */
import { handleRouteError, ok } from "@/lib/http/api-response";
import { requireSession } from "@/lib/middleware/require-session";
import { acceptOrganizationInvite } from "@/services/invite-service";

export async function POST(
  _request: Request,
  context: { params: Promise<{ organizationId: string; inviteId: string }> },
) {
  try {
    const { organizationId, inviteId } = await context.params;
    const sessionUser = await requireSession();
    const membership = await acceptOrganizationInvite({
      organizationId,
      inviteId,
      actorUserId: sessionUser.id,
    });
    return ok(membership);
  } catch (error) {
    return handleRouteError(error);
  }
}

