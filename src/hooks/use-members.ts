"use client";

/**
 * This file owns the React Query hooks for members and invites.
 * It is called by `src/components/organizations/member-access-panel.tsx`.
 * It calls `src/lib/fetcher.ts` and organization member-management routes.
 * A junior engineer often invalidates every query in the app after a mutation, which makes the UI feel slow and hides which slice of data actually changed.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type MembershipRoleValue } from "@/lib/contracts/frontend-types";
import { fetcher } from "@/lib/fetcher";

export type MemberRecord = {
  id: string;
  role: MembershipRoleValue;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
  };
};

export type InviteRecord = {
  id: string;
  organizationId: string;
  email: string;
  role: MembershipRoleValue;
  status: string;
  expiresAt: string;
  createdAt: string;
  invitedByUser: {
    id: string;
    name: string;
    email: string;
  };
};

const membersKey = (organizationId: string) => ["organizations", organizationId, "members"];
const invitesKey = (organizationId: string) => ["organizations", organizationId, "invites"];

export function useMembers(organizationId: string) {
  return useQuery({
    queryKey: membersKey(organizationId),
    queryFn: () =>
      fetcher<MemberRecord[]>(`/api/organizations/${organizationId}/members`),
  });
}

export function useInvites(organizationId: string, enabled: boolean) {
  return useQuery({
    enabled,
    queryKey: invitesKey(organizationId),
    queryFn: () =>
      fetcher<InviteRecord[]>(`/api/organizations/${organizationId}/invites`),
  });
}

export function useCreateInvite(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { email: string; role: "ORG_ADMIN" | "ORG_MEMBER" }) =>
      fetcher<InviteRecord>(`/api/organizations/${organizationId}/invites`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: invitesKey(organizationId) }),
        queryClient.invalidateQueries({ queryKey: membersKey(organizationId) }),
      ]);
    },
  });
}
