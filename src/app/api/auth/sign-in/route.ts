/**
 * This route signs a user in and creates a session cookie.
 * It is called by `src/components/auth/sign-in-form.tsx`.
 * It calls `src/lib/validation/auth-schemas.ts`, `src/services/auth-service.ts`, and `src/lib/http/api-response.ts`.
 * A junior engineer often writes auth routes that skip schema validation because the form "already validates", which leaves the server boundary soft.
 */
import { created, handleRouteError } from "@/lib/http/api-response";
import { parseJsonBody } from "@/lib/http/parse-request";
import { signInSchema } from "@/lib/validation/auth-schemas";
import { signIn } from "@/services/auth-service";

export async function POST(request: Request) {
  try {
    const input = await parseJsonBody(request, signInSchema);
    const sessionUser = await signIn(input);
    return created(sessionUser);
  } catch (error) {
    return handleRouteError(error);
  }
}

