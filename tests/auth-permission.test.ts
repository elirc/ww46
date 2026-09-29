import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/http/http-error";

const requireOrganizationAccessMock = vi.fn();

vi.mock("@/lib/middleware/require-organization-access", () => ({
  requireOrganizationAccess: requireOrganizationAccessMock,
}));

vi.mock("@/services/project-service", () => ({
  createOrganizationProject: vi.fn(),
  listOrganizationProjects: vi.fn(),
}));

describe("POST /api/organizations/[organizationId]/projects", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 403 when an org member tries to create a project", async () => {
    // Why this matters: this guards against the classic bug where read access accidentally becomes write access after a refactor.
    requireOrganizationAccessMock.mockRejectedValue(
      new HttpError(403, "You do not have permission to perform this action."),
    );

    const { POST } = await import("@/app/api/organizations/[organizationId]/projects/route");

    const request = new Request("http://localhost/api/organizations/org_1/projects", {
      method: "POST",
      body: JSON.stringify({
        name: "Billing Cleanup",
        code: "BILL-1",
        description: "Tighten monthly reconciliation and approval workflows.",
      }),
    });

    const response = await POST(request, {
      params: Promise.resolve({ organizationId: "org_1" }),
    });

    expect(response.status).toBe(403);
  });
});

