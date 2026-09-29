/**
 * This page renders the unauthenticated entry point and redirects signed-in users into their first organization.
 * It is called by the browser at `/sign-in`.
 * It calls auth and organization services plus `src/components/auth/sign-in-form.tsx`.
 * A junior engineer often lets signed-in users sit on the login page, which creates weird session UX and hides routing assumptions.
 */
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/auth/sign-in-form";
import { getCurrentSessionUser } from "@/services/auth-service";
import { listOrganizationsForAppShell } from "@/services/organization-service";

export default async function SignInPage() {
  const sessionUser = await getCurrentSessionUser();

  if (sessionUser) {
    const organizations = await listOrganizationsForAppShell(sessionUser.id);
    const firstOrganization = organizations[0];

    if (firstOrganization) {
      redirect(`/organizations/${firstOrganization.organizationSlug}`);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_top,_rgba(251,191,36,0.28),_transparent_28%),linear-gradient(180deg,_#faf7f2_0%,_#f5f1ea_100%)] px-6 py-16">
      <div className="absolute inset-0 bg-[linear-gradient(rgba(41,37,36,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(41,37,36,0.05)_1px,transparent_1px)] bg-[size:32px_32px] opacity-40" />
      <div className="relative grid w-full max-w-5xl gap-8 lg:grid-cols-[1fr_440px]">
        <section className="space-y-6 self-center">
          <p className="text-sm font-semibold uppercase tracking-[0.24em] text-amber-700">
            Multi-tenant SaaS starter
          </p>
          <h1 className="max-w-xl text-5xl font-semibold tracking-tight text-stone-950">
            Organizations, scoped roles, invites, and tenant-safe queries in one starter.
          </h1>
          <p className="max-w-2xl text-lg leading-8 text-stone-700">
            The app is intentionally structured around services, repositories, and explicit access
            guards so you can trace every request across the backend like a real product codebase.
          </p>
          <div className="grid gap-4 md:grid-cols-3">
            {[
              "DB-backed sessions with explicit auth guards",
              "Org-level RBAC separate from platform admin override",
              "Tenant-scoped repositories with inline isolation comments",
            ].map((item) => (
              <div
                key={item}
                className="rounded-2xl border border-stone-200 bg-white/70 px-4 py-4 text-sm leading-6 text-stone-700 shadow-sm backdrop-blur"
              >
                {item}
              </div>
            ))}
          </div>
        </section>

        <SignInForm />
      </div>
    </main>
  );
}
