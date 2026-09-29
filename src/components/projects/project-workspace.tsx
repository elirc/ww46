"use client";

/**
 * This file renders the tenant-scoped project management UI and speaks only to project hooks.
 * It is called by `src/app/(app)/organizations/[slug]/projects/page.tsx`.
 * It calls `src/hooks/use-projects.ts`.
 * A junior engineer often puts permission rules directly in the component and then forgets the server must still enforce them; here the UI hints match the server policy but do not replace it.
 */
import { useState } from "react";
import {
  useCreateProject,
  useProjects,
  useUpdateProjectStatus,
} from "@/hooks/use-projects";
import {
  type MembershipRoleValue,
  type ProjectStatusValue,
} from "@/lib/contracts/frontend-types";

function canManageProjects(role: MembershipRoleValue) {
  return role === "ORG_ADMIN" || role === "ORG_OWNER";
}

function ProjectStatusControls({
  organizationId,
  projectId,
  currentStatus,
  canManage,
}: {
  organizationId: string;
  projectId: string;
  currentStatus: ProjectStatusValue;
  canManage: boolean;
}) {
  const transitionMutation = useUpdateProjectStatus(organizationId, projectId);
  const nextSteps =
    currentStatus === "DRAFT"
      ? (["ACTIVE", "ARCHIVED"] as const)
      : currentStatus === "ACTIVE"
        ? (["ARCHIVED"] as const)
        : [];

  if (!canManage || nextSteps.length === 0) {
    return null;
  }

  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {nextSteps.map((status) => (
        <button
          key={status}
          type="button"
          className="rounded-full border border-stone-300 px-3 py-1 text-xs font-semibold text-stone-700 transition hover:border-stone-500"
          onClick={() => transitionMutation.mutate({ status })}
        >
          Move to {status.toLowerCase()}
        </button>
      ))}
    </div>
  );
}

export function ProjectWorkspace({
  organizationId,
  viewerRole,
}: {
  organizationId: string;
  viewerRole: MembershipRoleValue;
}) {
  const canManage = canManageProjects(viewerRole);
  const projectsQuery = useProjects(organizationId);
  const createProjectMutation = useCreateProject(organizationId);
  const [draft, setDraft] = useState({
    name: "",
    code: "",
    description: "",
  });

  return (
    <section className="space-y-8">
      <div className="space-y-2">
        <h2 className="text-2xl font-semibold text-stone-900">Projects</h2>
        <p className="max-w-2xl text-sm leading-6 text-stone-600">
          This screen only talks to tenant-scoped project routes. Even the cache key carries the
          organization ID so one workspace cannot reuse another tenant&apos;s data.
        </p>
      </div>

      {canManage ? (
        <form
          className="grid gap-4 rounded-3xl border border-stone-200 bg-white p-6 shadow-sm lg:grid-cols-[1fr_180px]"
          onSubmit={(event) => {
            event.preventDefault();
            createProjectMutation.mutate(draft, {
              onSuccess: () => {
                setDraft({ name: "", code: "", description: "" });
              },
            });
          }}
        >
          <div className="grid gap-4">
            <input
              className="rounded-2xl border border-stone-300 bg-stone-50 px-4 py-3 outline-none focus:border-amber-500 focus:bg-white"
              placeholder="Project name"
              value={draft.name}
              onChange={(event) =>
                setDraft((current) => ({ ...current, name: event.target.value }))
              }
            />
            <div className="grid gap-4 md:grid-cols-[180px_1fr]">
              <input
                className="rounded-2xl border border-stone-300 bg-stone-50 px-4 py-3 uppercase outline-none focus:border-amber-500 focus:bg-white"
                placeholder="ACME-OPS"
                value={draft.code}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, code: event.target.value }))
                }
              />
              <textarea
                className="min-h-28 rounded-2xl border border-stone-300 bg-stone-50 px-4 py-3 outline-none focus:border-amber-500 focus:bg-white"
                placeholder="Describe the operational work this project tracks."
                value={draft.description}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
              />
            </div>
          </div>
          <button
            type="submit"
            className="rounded-2xl bg-stone-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-stone-700"
          >
            Create project
          </button>
        </form>
      ) : null}

      {createProjectMutation.error ? (
        <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {createProjectMutation.error.message}
        </p>
      ) : null}

      {projectsQuery.isLoading ? (
        <div className="rounded-3xl border border-dashed border-stone-300 bg-stone-50 px-6 py-12 text-center text-sm text-stone-500">
          Loading projects...
        </div>
      ) : null}

      {projectsQuery.error ? (
        <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {projectsQuery.error.message}
        </p>
      ) : null}

      <div className="grid gap-4">
        {projectsQuery.data?.map((project) => (
          <article
            key={project.id}
            className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm"
          >
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div className="space-y-2">
                <div className="flex items-center gap-3">
                  <h3 className="text-xl font-semibold text-stone-900">{project.name}</h3>
                  <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-stone-700">
                    {project.status}
                  </span>
                </div>
                <p className="font-mono text-sm text-amber-700">{project.code}</p>
                <p className="max-w-2xl text-sm leading-6 text-stone-600">{project.description}</p>
              </div>
            </div>

            <ProjectStatusControls
              organizationId={organizationId}
              projectId={project.id}
              currentStatus={project.status}
              canManage={canManage}
            />
          </article>
        ))}

        {projectsQuery.data?.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-stone-300 bg-stone-50 px-6 py-12 text-center text-sm text-stone-500">
            No projects yet. Create the first tenant-scoped record for this organization.
          </div>
        ) : null}
      </div>
    </section>
  );
}
