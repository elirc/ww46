/**
 * This layout resolves the signed-in user, organization list, and currently selected organization shell.
 * It is called by the dashboard, projects, and members pages under the organization route segment.
 * It calls auth and organization services plus the organization switcher UI.
 * A junior engineer often fetches shell data separately on every page, which duplicates auth logic and makes navigation state inconsistent.
 */
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { OrganizationSwitcher } from "@/components/organizations/organization-switcher";
import { getCurrentSessionUser, signOut } from "@/services/auth-service";
import {
  getOrganizationBySlugForUser,
  listOrganizationsForAppShell,
} from "@/services/organization-service";

async function SignOutButton() {
  return (
    <form
      action={async () => {
        "use server";
        await signOut();
        redirect("/sign-in");
      }}
    >
      <button
        type="submit"
        className="rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700 transition hover:border-stone-500"
      >
        Sign out
      </button>
    </form>
  );
}

export default async function OrganizationLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}>) {
  const sessionUser = await getCurrentSessionUser();

  if (!sessionUser) {
    redirect("/sign-in");
  }

  const { slug } = await params;
  const organizations = await listOrganizationsForAppShell(sessionUser.id);
  const selectedOrganization = await getOrganizationBySlugForUser({
    slug,
    userId: sessionUser.id,
  }).catch(() => null);

  if (!selectedOrganization) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-stone-100">
      <div className="mx-auto grid min-h-screen max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[280px_1fr]">
        <aside className="rounded-[2rem] border border-stone-200 bg-[linear-gradient(180deg,_#fffaf2_0%,_#ffffff_100%)] p-6 shadow-sm">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-amber-700">
              Signed in as
            </p>
            <h2 className="text-xl font-semibold text-stone-950">{sessionUser.name}</h2>
            <p className="text-sm text-stone-600">{sessionUser.email}</p>
          </div>

          <div className="mt-8 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-stone-500">
              Organizations
            </p>
            <OrganizationSwitcher organizations={organizations} activeSlug={slug} />
          </div>

          <div className="mt-8 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-stone-500">
              Workspace
            </p>
            <div className="grid gap-2">
              <Link
                href={`/organizations/${slug}`}
                className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm font-semibold text-stone-700 transition hover:border-stone-300"
              >
                Dashboard
              </Link>
              <Link
                href={`/organizations/${slug}/projects`}
                className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm font-semibold text-stone-700 transition hover:border-stone-300"
              >
                Projects
              </Link>
              <Link
                href={`/organizations/${slug}/members`}
                className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm font-semibold text-stone-700 transition hover:border-stone-300"
              >
                Members & invites
              </Link>
            </div>
          </div>

          <div className="mt-8 rounded-2xl border border-stone-200 bg-stone-50 p-4">
            <div className="text-sm font-semibold text-stone-900">
              {selectedOrganization.organization.name}
            </div>
            <div className="mt-1 text-xs uppercase tracking-[0.18em] text-stone-500">
              {selectedOrganization.membershipRole.replace("ORG_", "").replace("_", " ")}
            </div>
          </div>

          <div className="mt-8">
            <SignOutButton />
          </div>
        </aside>

        <main className="space-y-6 rounded-[2rem] border border-stone-200 bg-white p-6 shadow-sm">
          {children}
        </main>
      </div>
    </div>
  );
}
