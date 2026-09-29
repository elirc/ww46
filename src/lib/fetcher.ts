/**
 * This file standardizes client-side API calls for React Query hooks.
 * It is called by `src/hooks/**`.
 * It calls the browser `fetch` API and understands the `{ data }` / `{ error }` response contract from `src/lib/http/api-response.ts`.
 * A junior engineer often leaves each hook to parse JSON and handle errors differently, which makes the frontend hard to reason about under failure.
 */
export async function fetcher<T>(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(input, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  const payload = await response.json();

  if (!response.ok) {
    throw new Error(payload.error?.message ?? "Request failed.");
  }

  return payload.data as T;
}

