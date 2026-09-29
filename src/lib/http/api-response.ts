/**
 * This file translates domain errors into JSON HTTP responses for route handlers.
 * It is called by API route files under `src/app/api/`.
 * It calls `src/lib/http/http-error.ts` and Next's response helpers.
 * A junior engineer often duplicates status mapping in every route file, which makes rejection paths drift over time.
 */
import { ZodError } from "zod";
import { NextResponse } from "next/server";
import { HttpError } from "@/lib/http/http-error";

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ data }, init);
}

export function created<T>(data: T) {
  return NextResponse.json({ data }, { status: 201 });
}

export function handleRouteError(error: unknown) {
  if (error instanceof HttpError) {
    return NextResponse.json(
      {
        error: {
          message: error.message,
          details: error.details,
        },
      },
      { status: error.status },
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          message: "Invalid request payload.",
          details: error.flatten(),
        },
      },
      { status: 400 },
    );
  }

  console.error(error);

  return NextResponse.json(
    {
      error: {
        message: "Internal server error.",
      },
    },
    { status: 500 },
  );
}
