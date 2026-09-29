import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentSessionUser } from "@/services/auth-service";
import { listOrganizationsForAppShell } from "@/services/organization-service";

export default async function Home() {
  const sessionUser = await getCurrentSessionUser();

  if (sessionUser) {
    const organizations = await listOrganizationsForAppShell(sessionUser.id);
    const firstOrganization = organizations[0];

    if (firstOrganization) {
      redirect(`/organizations/${firstOrganization.organizationSlug}`);
    }
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(251,191,36,0.18),_transparent_28%),radial-gradient(circle_at_bottom_right,_rgba(249,115,22,0.12),_transparent_26%),linear-gradient(180deg,_#faf7f2_0%,_#f5efe6_100%)] px-6 py-10">
      <section className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-6xl flex-col justify-between rounded-[2.5rem] border border-stone-200 bg-white/70 p-8 shadow-xl shadow-stone-200/50 backdrop-blur lg:p-12">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.24em] text-amber-700">
              TenantOS Starter
            </p>
            <h1 className="mt-3 max-w-3xl text-5xl font-semibold tracking-tight text-stone-950 lg:text-7xl">
              Build the boring but hard parts of SaaS correctly.
            </h1>
          </div>
          <Link
            href="/sign-in"
            className="rounded-full border border-stone-300 px-5 py-3 text-sm font-semibold text-stone-700 transition hover:border-stone-500"
          >
            Sign in
          </Link>
        </div>

        <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-6">
            <p className="max-w-2xl text-lg leading-8 text-stone-700">
              This starter is designed like a maintainable internal product, not a tutorial toy:
              service layer, repository layer, explicit role guards, and tenant-isolated queries with comments explaining why the filters exist.
            </p>
            <div className="grid gap-4 md:grid-cols-3">
              {[
                "Org memberships and platform admin stay separate.",
                "Every tenant-owned query carries an organization filter.",
                "Routes stay thin and push decisions into named services.",
              ].map((item) => (
                <div
                  key={item}
                  className="rounded-3xl border border-stone-200 bg-stone-50 px-5 py-5 text-sm leading-6 text-stone-700"
                >
                  {item}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[2rem] border border-stone-200 bg-stone-950 p-6 text-stone-50">
            <p className="font-mono text-xs uppercase tracking-[0.24em] text-amber-300">
              Seeded demo users
            </p>
            <div className="mt-4 space-y-3 text-sm leading-6 text-stone-200">
              <p>owner@acme.test / demo12345</p>
              <p>admin@acme.test / demo12345</p>
              <p>member@acme.test / demo12345</p>
              <p>owner@globex.test / demo12345</p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
