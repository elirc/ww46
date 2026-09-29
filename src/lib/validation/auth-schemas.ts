/**
 * This file defines auth request validation at the API boundary.
 * It is called by auth route files under `src/app/api/auth/`.
 * It calls Zod only.
 * A junior engineer often validates only on the client form, which leaves the server route open to malformed requests.
 */
import { z } from "zod";

export const signInSchema = z.object({
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  password: z.string().min(8, "Password must be at least 8 characters long."),
});
