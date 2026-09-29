import { describe, expect, it, vi } from "vitest";
import { findProjectByIdScoped } from "@/repositories/project-repository";

describe("findProjectByIdScoped", () => {
  it("includes organizationId in the project lookup filter", async () => {
    // Why this matters: this catches the production bug class where a globally unique-looking ID is queried without its tenant boundary and leaks another org's data.
    const findFirst = vi.fn().mockResolvedValue(null);
    const fakeDb = {
      project: {
        findFirst,
      },
    } as unknown as Parameters<typeof findProjectByIdScoped>[1];

    await findProjectByIdScoped(
      {
        organizationId: "org_acme",
        projectId: "project_shared_id",
      },
      fakeDb,
    );

    expect(findFirst).toHaveBeenCalledWith({
      where: {
        id: "project_shared_id",
        organizationId: "org_acme",
      },
    });
  });
});
