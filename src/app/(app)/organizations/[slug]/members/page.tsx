/**
 * This page mounts the member and invite management workspace for one organization.
 * It is called by the browser at `/organizations/[slug]/members`.
 * It calls auth and organization services before rendering `src/components/organizations/member-access-panel.tsx`.
 * A junior engineer often lets admin-only data be fetched optimistically on the client first, which can expose the wrong shape before the server rejects it.
 */
import { notFound, redirect } from "next/navigation";
import { MemberAccessPanel } from "@/components/organizations/member-access-panel";
import { getCurrentSessionUser } from "@/services/auth-service";
import { getOrganizationBySlugForUser } from "@/services/organization-service";

export default async function OrganizationMembersPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const sessionUser = await getCurrentSessionUser();

  if (!sessionUser) {
    redirect("/sign-in");
  }

  const { slug } = await params;
  const organizationContext = await getOrganizationBySlugForUser({
    slug,
    userId: sessionUser.id,
  }).catch(() => null);

  if (!organizationContext) {
    notFound();
  }

  return (
    <MemberAccessPanel
      organizationId={organizationContext.organization.id}
      viewerRole={organizationContext.membershipRole}
    />
  );
}
