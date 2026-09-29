/**
 * This file defines the session-facing auth shape shared across guards, services, and UI shell loaders.
 * It is called by `src/services/auth-service.ts` and organization guard utilities.
 * It calls Prisma enum types for role safety.
 * A junior engineer often passes raw Prisma models straight into the UI, which leaks more fields than the session actually needs.
 */
import { MembershipRole, PlatformRole } from "@prisma/client";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  platformRole: PlatformRole;
};

export type OrganizationMembershipSummary = {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  role: MembershipRole;
};

