/**
 * This file defines browser-safe role and status literals shared by client hooks and components.
 * It is called by client-side files under `src/hooks/` and `src/components/`.
 * It calls no server-only modules.
 * A junior engineer often imports Prisma enums into client components, which drags server-oriented packages across the client boundary and breaks builds.
 */
export const membershipRoles = ["ORG_OWNER", "ORG_ADMIN", "ORG_MEMBER"] as const;
export type MembershipRoleValue = (typeof membershipRoles)[number];

export const projectStatuses = ["DRAFT", "ACTIVE", "ARCHIVED"] as const;
export type ProjectStatusValue = (typeof projectStatuses)[number];
