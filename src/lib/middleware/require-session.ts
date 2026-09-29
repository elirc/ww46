/**
 * This file is the reusable auth guard for protected routes and page loaders.
 * It is called by API route handlers and authenticated app pages.
 * It calls `src/services/auth-service.ts`.
 * A junior engineer often repeats session checks inline and accidentally skips one endpoint during future feature work.
 */
import { requireCurrentSessionUser } from "@/services/auth-service";

export async function requireSession() {
  return requireCurrentSessionUser();
}

