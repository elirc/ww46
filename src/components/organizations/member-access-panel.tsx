"use client";

/**
 * This file renders organization members plus invite management for admins.
 * It is called by `src/app/(app)/organizations/[slug]/members/page.tsx`.
 * It calls member and invite React Query hooks.
 * A junior engineer often mixes member listing and invite creation into one untyped fetch blob; splitting the hooks keeps each permission boundary clear.
 */
import { useState } from "react";
import { useCreateInvite, useInvites, useMembers } from "@/hooks/use-members";
import { type MembershipRoleValue } from "@/lib/contracts/frontend-types";

function canManageInvites(role: MembershipRoleValue) {
  return role === "ORG_ADMIN" || role === "ORG_OWNER";
}

export function MemberAccessPanel({
  organizationId,
  viewerRole,
}: {
  organizationId: string;
  viewerRole: MembershipRoleValue;
}) {
  const membersQuery = useMembers(organizationId);
  const inviteEnabled = canManageInvites(viewerRole);
  const invitesQuery = useInvites(organizationId, inviteEnabled);
  const createInviteMutation = useCreateInvite(organizationId);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"ORG_ADMIN" | "ORG_MEMBER">("ORG_MEMBER");

  return (
    <section className="grid gap-8 xl:grid-cols-[1.2fr_0.8fr]">
      <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
        <div className="mb-4 space-y-1">
          <h2 className="text-2xl font-semibold text-stone-900">Members</h2>
          <p className="text-sm leading-6 text-stone-600">
            The member list is still tenant data, so the read path goes through the same organization
            access guard as write actions.
          </p>
        </div>

        <div className="space-y-3">
          {membersQuery.isLoading ? (
            <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50 px-4 py-8 text-center text-sm text-stone-500">
              Loading members...
            </div>
          ) : null}

          {membersQuery.error ? (
            <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {membersQuery.error.message}
            </p>
          ) : null}

          {membersQuery.data?.map((member) => (
            <div
              key={member.id}
              className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 md:flex-row md:items-center"
            >
              <div>
                <div className="font-semibold text-stone-900">{member.user.name}</div>
                <div className="text-sm text-stone-600">{member.user.email}</div>
              </div>
              <span className="mt-2 rounded-full bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-stone-600 md:mt-0">
                {member.role.replace("ORG_", "").replace("_", " ")}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-6">
        {inviteEnabled ? (
          <form
            className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm"
            onSubmit={(event) => {
              event.preventDefault();
              createInviteMutation.mutate(
                {
                  email,
                  role,
                },
                {
                  onSuccess: () => {
                    setEmail("");
                    setRole("ORG_MEMBER");
                  },
                },
              );
            }}
          >
            <div className="space-y-1">
              <h3 className="text-xl font-semibold text-stone-900">Invite someone</h3>
              <p className="text-sm leading-6 text-stone-600">
                Only admins and owners can create pending membership records.
              </p>
            </div>

            <div className="mt-4 space-y-4">
              <input
                className="w-full rounded-2xl border border-stone-300 bg-stone-50 px-4 py-3 outline-none focus:border-amber-500 focus:bg-white"
                placeholder="teammate@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
              <select
                className="w-full rounded-2xl border border-stone-300 bg-stone-50 px-4 py-3 outline-none focus:border-amber-500 focus:bg-white"
                value={role}
                onChange={(event) =>
                  setRole(event.target.value as "ORG_ADMIN" | "ORG_MEMBER")
                }
              >
                <option value="ORG_MEMBER">Member</option>
                <option value="ORG_ADMIN">Admin</option>
              </select>
              <button
                type="submit"
                className="w-full rounded-2xl bg-stone-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-stone-700"
              >
                Send invite
              </button>
              {createInviteMutation.error ? (
                <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {createInviteMutation.error.message}
                </p>
              ) : null}
            </div>
          </form>
        ) : null}

        {inviteEnabled ? (
          <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
            <div className="mb-4 space-y-1">
              <h3 className="text-xl font-semibold text-stone-900">Pending invites</h3>
              <p className="text-sm leading-6 text-stone-600">
                Invite state lives in the backend so admin views and acceptance flows agree on the same source of truth.
              </p>
            </div>

            <div className="space-y-3">
              {invitesQuery.isLoading ? (
                <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50 px-4 py-8 text-center text-sm text-stone-500">
                  Loading invites...
                </div>
              ) : null}

              {invitesQuery.error ? (
                <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {invitesQuery.error.message}
                </p>
              ) : null}

              {invitesQuery.data?.map((invite) => (
                <div
                  key={invite.id}
                  className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3"
                >
                  <div className="font-semibold text-stone-900">{invite.email}</div>
                  <div className="text-xs uppercase tracking-[0.18em] text-stone-500">
                    {invite.role.replace("ORG_", "").replace("_", " ")} • {invite.status}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
