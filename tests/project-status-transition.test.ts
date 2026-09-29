import { beforeEach, describe, expect, it, vi } from "vitest";
import { MembershipRole, ProjectStatus } from "@prisma/client";

const findProjectByIdScopedMock = vi.fn();

vi.mock("@/repositories/project-repository", () => ({
  createProject: vi.fn(),
  listProjectsByOrganization: vi.fn(),
  updateProjectStatus: vi.fn(),
  findProjectByIdScoped: findProjectByIdScopedMock,
}));

vi.mock("@/repositories/audit-log-repository", () => ({
  createAuditLog: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    $transaction: vi.fn(async (callback: (tx: unknown) => unknown) => callback({})),
  },
}));

describe("transitionOrganizationProjectStatus", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects reactivating an archived project", async () => {
    // Why this matters: archived records often drive downstream reporting, so allowing a silent reactivation can corrupt audit expectations.
    findProjectByIdScopedMock.mockResolvedValue({
      id: "project_1",
      organizationId: "org_1",
      status: ProjectStatus.ARCHIVED,
    });

    const { transitionOrganizationProjectStatus } = await import("@/services/project-service");

    await expect(
      transitionOrganizationProjectStatus({
        organizationId: "org_1",
        projectId: "project_1",
        actorUserId: "user_1",
        actorRole: MembershipRole.ORG_ADMIN,
        nextStatus: ProjectStatus.ACTIVE,
      }),
    ).rejects.toMatchObject({
      status: 409,
    });
  });
});

