/**
 * This route lists the organizations the signed-in user belongs to.
 * It is called by authenticated shell clients that need organization navigation data.
 * It calls `src/lib/middleware/require-session.ts` and `src/services/organization-service.ts`.
 * A junior engineer often reaches for a broad `organization.findMany()` here, which would expose tenant names the user should not see.
 */
import { handleRouteError, ok } from "@/lib/http/api-response";
import { requireSession } from "@/lib/middleware/require-session";
import { listOrganizationsForAppShell } from "@/services/organization-service";

export async function GET() {
  try {
    const sessionUser = await requireSession();
    const organizations = await listOrganizationsForAppShell(sessionUser.id);
    return ok(organizations);
  } catch (error) {
    return handleRouteError(error);
  }
}

