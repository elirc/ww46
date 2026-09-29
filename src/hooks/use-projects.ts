"use client";

/**
 * This file owns the React Query hooks for tenant-scoped project APIs.
 * It is called by `src/components/projects/project-workspace.tsx`.
 * It calls `src/lib/fetcher.ts` and the project API routes.
 * A junior engineer often hard-codes query keys without the organization ID, which causes one tenant's data to bleed into another tenant's cache.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ProjectStatusValue } from "@/lib/contracts/frontend-types";
import { fetcher } from "@/lib/fetcher";

export type ProjectRecord = {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  description: string;
  status: ProjectStatusValue;
  createdAt: string;
  updatedAt: string;
};

const projectsKey = (organizationId: string) => ["organizations", organizationId, "projects"];

export function useProjects(organizationId: string) {
  return useQuery({
    queryKey: projectsKey(organizationId),
    queryFn: () =>
      fetcher<ProjectRecord[]>(`/api/organizations/${organizationId}/projects`),
  });
}

export function useCreateProject(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { name: string; code: string; description: string }) =>
      fetcher<ProjectRecord>(`/api/organizations/${organizationId}/projects`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: projectsKey(organizationId),
      });
    },
  });
}

export function useUpdateProjectStatus(organizationId: string, projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { status: ProjectStatusValue }) =>
      fetcher<ProjectRecord>(
        `/api/organizations/${organizationId}/projects/${projectId}`,
        {
          method: "PATCH",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: projectsKey(organizationId),
      });
    },
  });
}
