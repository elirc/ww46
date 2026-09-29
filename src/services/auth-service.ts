/**
 * This file owns the end-to-end auth flow: password verification, session persistence, and session lookup.
 * It is called by auth routes, page guards, and reusable middleware helpers.
 * It calls repositories in `src/repositories/user-repository.ts` and `src/repositories/session-repository.ts`, plus cookie helpers in `src/lib/auth/session.ts`.
 * A junior engineer often lets route handlers orchestrate auth details directly, which makes session behavior inconsistent and hard to test.
 */
import { HttpError } from "@/lib/http/http-error";
import { verifyPassword } from "@/lib/auth/password";
import {
  buildSessionPayload,
  clearSessionCookie,
  getSessionCookie,
  hashSessionToken,
  setSessionCookie,
} from "@/lib/auth/session";
import type { SessionUser } from "@/lib/auth/auth-types";
import {
  createSession,
  findValidSessionByTokenHash,
  revokeSessionByTokenHash,
} from "@/repositories/session-repository";
import { findUserByEmail } from "@/repositories/user-repository";

function toSessionUser(input: {
  id: string;
  email: string;
  name: string;
  platformRole: import("@prisma/client").PlatformRole;
}): SessionUser {
  return {
    id: input.id,
    email: input.email,
    name: input.name,
    platformRole: input.platformRole,
  };
}

export async function signIn(input: { email: string; password: string }) {
  const user = await findUserByEmail(input.email);

  if (!user) {
    throw new HttpError(401, "Invalid email or password.");
  }

  const passwordMatches = await verifyPassword(input.password, user.passwordHash);

  if (!passwordMatches) {
    throw new HttpError(401, "Invalid email or password.");
  }

  const sessionPayload = buildSessionPayload();

  await createSession({
    tokenHash: sessionPayload.tokenHash,
    userId: user.id,
    expiresAt: sessionPayload.expiresAt,
  });

  await setSessionCookie(sessionPayload.rawToken, sessionPayload.expiresAt);

  return toSessionUser(user);
}

export async function getCurrentSessionUser(): Promise<SessionUser | null> {
  const rawToken = await getSessionCookie();

  if (!rawToken) {
    return null;
  }

  const session = await findValidSessionByTokenHash(hashSessionToken(rawToken));

  if (!session) {
    await clearSessionCookie();
    return null;
  }

  return toSessionUser(session.user);
}

export async function requireCurrentSessionUser() {
  const sessionUser = await getCurrentSessionUser();

  if (!sessionUser) {
    throw new HttpError(401, "You must sign in first.");
  }

  return sessionUser;
}

export async function signOut() {
  const rawToken = await getSessionCookie();

  if (rawToken) {
    await revokeSessionByTokenHash(hashSessionToken(rawToken));
  }

  await clearSessionCookie();
}

