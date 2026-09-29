/**
 * This route revokes the current session and clears the cookie.
 * It is called by authenticated shell actions.
 * It calls `src/services/auth-service.ts`.
 * A junior engineer often deletes only the cookie and forgets to revoke the server-side session record, leaving stolen tokens valid.
 */
import { handleRouteError, ok } from "@/lib/http/api-response";
import { signOut } from "@/services/auth-service";

export async function POST() {
  try {
    await signOut();
    return ok({ success: true });
  } catch (error) {
    return handleRouteError(error);
  }
}

