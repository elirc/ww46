/**
 * This file defines invite payload validation for tenant-scoped member management.
 * It is called by `src/app/api/organizations/[organizationId]/invites/route.ts`.
 * It calls Prisma enum types through Zod literals.
 * A junior engineer often trusts UI dropdowns for role inputs, which allows forged requests to assign invalid or higher-than-expected roles.
 */
import { MembershipRole } from "@prisma/client";
import { z } from "zod";

export const createInviteSchema = z.object({
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  role: z.enum([
    MembershipRole.ORG_ADMIN,
    MembershipRole.ORG_MEMBER,
  ]),
});
