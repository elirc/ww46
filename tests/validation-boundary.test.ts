import { describe, expect, it } from "vitest";
import { createProjectSchema } from "@/lib/validation/project-schemas";

describe("createProjectSchema", () => {
  it("rejects a malformed project code before business logic runs", () => {
    // Why this matters: if normalization and shape checks do not fire here, bad tenant data reaches the service layer and uniqueness rules become unreliable.
    const result = createProjectSchema.safeParse({
      name: "Quarterly Close",
      code: "bad code",
      description: "Coordinate the close process across finance and operations.",
    });

    expect(result.success).toBe(false);
  });
});

