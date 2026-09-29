/**
 * This file renders the organization navigation used by the authenticated shell.
 * It is called by `src/app/(app)/organizations/[slug]/layout.tsx`.
 * It calls Next `Link`.
 * A junior engineer often couples navigation to IDs only; using slugs in URLs gives humans something reviewable while APIs still use stable IDs under the hood.
 */
import { clsx } from "clsx";
import Link from "next/link";
import type { OrganizationMembershipSummary } from "@/lib/auth/auth-types";

export function OrganizationSwitcher({
  organizations,
  activeSlug,
}: {
  organizations: OrganizationMembershipSummary[];
  activeSlug: string;
}) {
  return (
    <nav className="space-y-2">
      {organizations.map((organization) => (
        <Link
          key={organization.organizationId}
          href={`/organizations/${organization.organizationSlug}`}
          className={clsx(
            "block rounded-2xl border px-4 py-3 transition",
            organization.organizationSlug === activeSlug
              ? "border-amber-400 bg-amber-50 text-amber-950 shadow-sm"
              : "border-stone-200 bg-white/70 text-stone-700 hover:border-stone-300 hover:bg-white",
          )}
        >
          <div className="text-sm font-semibold">{organization.organizationName}</div>
          <div className="text-xs uppercase tracking-[0.18em] text-stone-500">
            {organization.role.replace("ORG_", "").replace("_", " ")}
          </div>
        </Link>
      ))}
    </nav>
  );
}

