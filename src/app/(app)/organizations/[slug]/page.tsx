/**
 * This page renders the organization dashboard read model.
 * It is called by the browser at `/organizations/[slug]`.
 * It calls auth and organization services to assemble server-rendered dashboard data.
 * A junior engineer often fetches dashboard cards directly from multiple repositories here, which buries business read models inside the page layer.
 */
import { notFound, redirect } from "next/navigation";
import { getCurrentSessionUser } from "@/services/auth-service";
import {
  getOrganizationBySlugForUser,
  getOrganizationDashboard,
} from "@/services/organization-service";

export default async function OrganizationDashboardPage({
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

  const dashboard = await getOrganizationDashboard({
    organizationId: organizationContext.organization.id,
    userId: sessionUser.id,
  });

  return (
    <section className="space-y-8">
      <div className="space-y-2">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-amber-700">
          Organization dashboard
        </p>
        <h1 className="text-4xl font-semibold tracking-tight text-stone-950">
          {dashboard.organization.name}
        </h1>
        <p className="max-w-3xl text-sm leading-6 text-stone-600">
          This page is server-rendered from service-layer read models, while the interactive project and member
          screens use React Query against the same guarded API routes.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {[
          { label: "Projects", value: dashboard.stats.projectCount },
          { label: "Members", value: dashboard.stats.memberCount },
          {
            label: "Pending invites",
            value:
              dashboard.stats.inviteCount === null
                ? "Restricted"
                : dashboard.stats.inviteCount,
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-3xl border border-stone-200 bg-[linear-gradient(180deg,_#fffdf8_0%,_#ffffff_100%)] p-6"
          >
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-stone-500">
              {item.label}
            </div>
            <div className="mt-3 text-4xl font-semibold text-stone-950">{item.value}</div>
          </div>
        ))}
      </div>

      <div className="rounded-3xl border border-stone-200 bg-stone-50 p-6">
        <h2 className="text-2xl font-semibold text-stone-900">Recent audit activity</h2>
        <div className="mt-4 space-y-3">
          {dashboard.recentAuditLogs.map((entry) => (
            <div
              key={entry.id}
              className="rounded-2xl border border-stone-200 bg-white px-4 py-4"
            >
              <div className="text-sm font-semibold text-stone-900">{entry.action}</div>
              <div className="mt-1 text-sm text-stone-600">
                {entry.actorUser.name} touched {entry.targetType} {entry.targetId}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
