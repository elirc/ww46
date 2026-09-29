/**
 * This route returns the currently signed-in user if a valid session exists.
 * It is called by future authenticated client features and is useful during debugging.
 * It calls `src/services/auth-service.ts`.
 * A junior engineer often exposes too much session detail here; this route returns only the shaped session user.
 */
import { handleRouteError, ok } from "@/lib/http/api-response";
import { getCurrentSessionUser } from "@/services/auth-service";

export async function GET() {
  try {
    const sessionUser = await getCurrentSessionUser();
    return ok(sessionUser);
  } catch (error) {
    return handleRouteError(error);
  }
}

