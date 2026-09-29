"use client";

/**
 * This file renders the sign-in form and calls the auth route.
 * It is called by `src/app/sign-in/page.tsx`.
 * It calls `src/lib/fetcher.ts` and Next navigation.
 * A junior engineer often treats auth forms as purely visual components, but they are part of the session-entry boundary and need explicit failure handling.
 */
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { fetcher } from "@/lib/fetcher";

export function SignInForm() {
  const router = useRouter();
  const [email, setEmail] = useState("owner@acme.test");
  const [password, setPassword] = useState("demo12345");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  return (
    <form
      className="space-y-4 rounded-3xl border border-stone-200 bg-white/80 p-8 shadow-lg shadow-stone-200/70 backdrop-blur"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);

        startTransition(async () => {
          try {
            await fetcher("/api/auth/sign-in", {
              method: "POST",
              body: JSON.stringify({ email, password }),
            });

            router.push("/");
            router.refresh();
          } catch (requestError) {
            setError(
              requestError instanceof Error
                ? requestError.message
                : "Unable to sign in.",
            );
          }
        });
      }}
    >
      <div className="space-y-1">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-amber-700">
          Demo access
        </p>
        <h1 className="text-3xl font-semibold text-stone-900">Sign in to the starter</h1>
        <p className="text-sm leading-6 text-stone-600">
          Use the seeded credentials or swap to another demo user from `prisma/seed.ts`.
        </p>
      </div>

      <label className="block space-y-2 text-sm font-medium text-stone-700">
        <span>Email</span>
        <input
          className="w-full rounded-2xl border border-stone-300 bg-stone-50 px-4 py-3 outline-none transition focus:border-amber-500 focus:bg-white"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          type="email"
          autoComplete="email"
        />
      </label>

      <label className="block space-y-2 text-sm font-medium text-stone-700">
        <span>Password</span>
        <input
          className="w-full rounded-2xl border border-stone-300 bg-stone-50 px-4 py-3 outline-none transition focus:border-amber-500 focus:bg-white"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          type="password"
          autoComplete="current-password"
        />
      </label>

      {error ? (
        <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        className="w-full rounded-2xl bg-stone-900 px-4 py-3 text-sm font-semibold text-stone-50 transition hover:bg-stone-700 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isPending}
      >
        {isPending ? "Signing in..." : "Sign in"}
      </button>
    </form>
  );
}

