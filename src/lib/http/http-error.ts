/**
 * This file defines explicit HTTP-shaped errors so routes can reject invalid or unauthorized requests consistently.
 * It is called by guard utilities, services, and request parsers.
 * It calls no other application modules.
 * A junior engineer often throws plain strings or generic errors from business logic, which makes authorization and validation failures inconsistent at the API boundary.
 */
export class HttpError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.details = details;
  }
}

