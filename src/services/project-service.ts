/**
 * This file owns project CRUD business rules and status transitions.
 * It is called by project API routes and UI-facing loaders.
 * It calls project repositories, audit logging, and centralized organization policy helpers.
 * A junior engineer often treats CRUD as repository-only work, but status transitions and permission checks belong in the service layer.
 */
import { MembershipRole, Prisma, ProjectStatus } from "@prisma/client";
import {
  assertMinimumMembershipRole,
  assertValidProjectStatusTransition,
  canManageProjects,
} from "@/lib/authorization/organization-policy";
import { prisma } from "@/lib/db";
import { HttpError } from "@/lib/http/http-error";
import { createAuditLog } from "@/repositories/audit-log-repository";
import {
  createProject,
  findProjectByIdScoped,
  listProjectsByOrganization,
  updateProjectStatus,
} from "@/repositories/project-repository";

export async function listOrganizationProjects(input: {
  organizationId: string;
  viewerRole: MembershipRole;
}) {
  assertMinimumMembershipRole(input.viewerRole, MembershipRole.ORG_MEMBER);
  return listProjectsByOrganization(input.organizationId);
}

export async function createOrganizationProject(input: {
  organizationId: string;
  actorUserId: string;
  actorRole: MembershipRole;
  name: string;
  code: string;
  description: string;
}) {
  if (!canManageProjects(input.actorRole)) {
    throw new HttpError(403, "Only organization admins can create projects.");
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const project = await createProject(
        {
          organizationId: input.organizationId,
          name: input.name,
          code: input.code,
          description: input.description,
        },
        tx,
      );

      await createAuditLog(
        {
          organizationId: input.organizationId,
          actorUserId: input.actorUserId,
          action: "project.created",
          targetType: "Project",
          targetId: project.id,
          metadata: {
            code: project.code,
            status: project.status,
          },
        },
        tx,
      );

      return project;
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new HttpError(409, "That project code already exists inside this organization.");
    }

    throw error;
  }
}

export async function transitionOrganizationProjectStatus(input: {
  organizationId: string;
  projectId: string;
  actorUserId: string;
  actorRole: MembershipRole;
  nextStatus: ProjectStatus;
}) {
  if (!canManageProjects(input.actorRole)) {
    throw new HttpError(403, "Only organization admins can change project status.");
  }

  const project = await findProjectByIdScoped({
    organizationId: input.organizationId,
    projectId: input.projectId,
  });

  if (!project) {
    throw new HttpError(404, "Project not found.");
  }

  assertValidProjectStatusTransition(project.status, input.nextStatus);

  return prisma.$transaction(async (tx) => {
    const transition = await updateProjectStatus(
      {
        organizationId: input.organizationId,
        projectId: input.projectId,
        status: input.nextStatus,
      },
      tx,
    );

    if (transition.count !== 1) {
      throw new HttpError(409, "Project changed before this status transition could be applied.");
    }

    const updatedProject = await findProjectByIdScoped(
      {
        organizationId: input.organizationId,
        projectId: input.projectId,
      },
      tx,
    );

    if (!updatedProject) {
      // ⚠️ SENIOR NOTE: If a scoped re-read fails after the update, treat it like an integrity issue rather than returning stale pre-update data.
      throw new HttpError(500, "Project changed state but could not be reloaded.");
    }

    await createAuditLog(
      {
        organizationId: input.organizationId,
        actorUserId: input.actorUserId,
        action: "project.status_changed",
        targetType: "Project",
        targetId: project.id,
        metadata: {
          from: project.status,
          to: input.nextStatus,
        },
      },
      tx,
    );

    return updatedProject;
  });
}
