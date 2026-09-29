/**
 * This file validates the runtime environment so services fail fast with a clear contract.
 * It is called by `src/lib/db.ts` and `src/lib/auth/session.ts`.
 * It calls Zod to parse `process.env`.
 * A junior engineer often reads env vars inline all over the codebase, which hides configuration drift and makes production failures harder to trace.
 */
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1).default("file:./dev.db"),
  SESSION_TTL_HOURS: z.coerce.number().int().positive().default(168),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

export const env = envSchema.parse({
  DATABASE_URL: process.env.DATABASE_URL,
  SESSION_TTL_HOURS: process.env.SESSION_TTL_HOURS,
  NODE_ENV: process.env.NODE_ENV,
});
