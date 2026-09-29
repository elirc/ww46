/**
 * This page mounts the project workspace for one organization.
 * It is called by the browser at `/organizations/[slug]/projects`.
 * It calls auth and organization services to resolve tenant context before handing control to the client project component.
 * A junior engineer often lets the client discover tenant context by itself, which duplicates auth logic and makes page loads flicker.
 */
import { notFound, redirect } from "next/navigation";
import { ProjectWorkspace } from "@/components/projects/project-workspace";
import { getCurrentSessionUser } from "@/services/auth-service";
import { getOrganizationBySlugForUser } from "@/services/organization-service";

export default async function OrganizationProjectsPage({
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
    <ProjectWorkspace
      organizationId={organizationContext.organization.id}
      viewerRole={organizationContext.membershipRole}
    />
  );
}
