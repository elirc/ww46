/**
 * This file owns JSON body parsing and Zod validation at the request boundary.
 * It is called by API route handlers before they hand off to services.
 * It calls Zod schemas supplied by `src/lib/validation/**`.
 * A junior engineer often validates after business logic has already started running, which leaves partial side effects around bad input.
 */
import { z } from "zod";

export async function parseJsonBody<TSchema extends z.ZodTypeAny>(
  request: Request,
  schema: TSchema,
): Promise<z.infer<TSchema>> {
  const body = await request.json();
  return schema.parse(body);
}

