/**
 * This file owns session token creation, hashing, expiration, and cookie storage.
 * It is called by `src/services/auth-service.ts`, auth guards, and sign-out routes.
 * It calls `src/lib/env.ts`, `next/headers`, and Node's crypto APIs.
 * A junior engineer often stores raw session tokens in the database, which turns a read-only data leak into an account-takeover event.
 */
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { addHours } from "date-fns";
import { env } from "@/lib/env";

export const SESSION_COOKIE_NAME = "starter_session";

export type SessionCookiePayload = {
  rawToken: string;
  tokenHash: string;
  expiresAt: Date;
};

export function hashSessionToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function buildSessionPayload(): SessionCookiePayload {
  const rawToken = randomBytes(32).toString("hex");

  return {
    rawToken,
    tokenHash: hashSessionToken(rawToken),
    expiresAt: addHours(new Date(), env.SESSION_TTL_HOURS),
  };
}

export async function setSessionCookie(rawToken: string, expiresAt: Date) {
  const cookieStore = await cookies();

  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/",
    expires: new Date(0),
  });
}

export async function getSessionCookie() {
  const cookieStore = await cookies();
  return cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
}

