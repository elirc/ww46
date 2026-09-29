/**
 * This seed script creates demo organizations, memberships, projects, invites, and users for the starter.
 * It is called by `package.json#db:seed` after the schema is pushed with Prisma.
 * It calls `src/lib/auth/password.ts` for password hashing and `@prisma/client` for persistence.
 * A junior engineer often seeds data without preserving the same role and tenant rules used by the app, which makes the starter misleading to learn from.
 */
import {
  PrismaClient,
  InviteStatus,
  MembershipRole,
  PlatformRole,
  ProjectStatus,
} from "@prisma/client";
import { hashPassword } from "../src/lib/auth/password";

const prisma = new PrismaClient();

async function upsertUser(input: {
  email: string;
  name: string;
  password: string;
  platformRole?: PlatformRole;
}) {
  return prisma.user.upsert({
    where: { email: input.email },
    update: {
      name: input.name,
      passwordHash: await hashPassword(input.password),
      platformRole: input.platformRole ?? PlatformRole.USER,
    },
    create: {
      email: input.email,
      name: input.name,
      passwordHash: await hashPassword(input.password),
      platformRole: input.platformRole ?? PlatformRole.USER,
    },
  });
}

async function main() {
  const [owner, acmeAdmin, acmeMember, globexOwner] = await Promise.all([
    upsertUser({
      email: "owner@acme.test",
      name: "Avery Owner",
      password: "demo12345",
    }),
    upsertUser({
      email: "admin@acme.test",
      name: "Parker Admin",
      password: "demo12345",
    }),
    upsertUser({
      email: "member@acme.test",
      name: "Jordan Member",
      password: "demo12345",
    }),
    upsertUser({
      email: "owner@globex.test",
      name: "Morgan Globex",
      password: "demo12345",
    }),
    upsertUser({
      email: "platform@starter.test",
      name: "Riley Platform",
      password: "demo12345",
      platformRole: PlatformRole.PLATFORM_ADMIN,
    }),
  ]);

  const acme = await prisma.organization.upsert({
    where: { slug: "acme" },
    update: { name: "Acme Corporation" },
    create: { name: "Acme Corporation", slug: "acme" },
  });

  const globex = await prisma.organization.upsert({
    where: { slug: "globex" },
    update: { name: "Globex Industries" },
    create: { name: "Globex Industries", slug: "globex" },
  });

  await Promise.all([
    prisma.membership.upsert({
      where: {
        organizationId_userId: {
          organizationId: acme.id,
          userId: owner.id,
        },
      },
      update: { role: MembershipRole.ORG_OWNER },
      create: {
        organizationId: acme.id,
        userId: owner.id,
        role: MembershipRole.ORG_OWNER,
      },
    }),
    prisma.membership.upsert({
      where: {
        organizationId_userId: {
          organizationId: acme.id,
          userId: acmeAdmin.id,
        },
      },
      update: { role: MembershipRole.ORG_ADMIN },
      create: {
        organizationId: acme.id,
        userId: acmeAdmin.id,
        role: MembershipRole.ORG_ADMIN,
      },
    }),
    prisma.membership.upsert({
      where: {
        organizationId_userId: {
          organizationId: acme.id,
          userId: acmeMember.id,
        },
      },
      update: { role: MembershipRole.ORG_MEMBER },
      create: {
        organizationId: acme.id,
        userId: acmeMember.id,
        role: MembershipRole.ORG_MEMBER,
      },
    }),
    prisma.membership.upsert({
      where: {
        organizationId_userId: {
          organizationId: globex.id,
          userId: globexOwner.id,
        },
      },
      update: { role: MembershipRole.ORG_OWNER },
      create: {
        organizationId: globex.id,
        userId: globexOwner.id,
        role: MembershipRole.ORG_OWNER,
      },
    }),
    prisma.membership.upsert({
      where: {
        organizationId_userId: {
          organizationId: globex.id,
          userId: owner.id,
        },
      },
      update: { role: MembershipRole.ORG_MEMBER },
      create: {
        organizationId: globex.id,
        userId: owner.id,
        role: MembershipRole.ORG_MEMBER,
      },
    }),
  ]);

  await Promise.all([
    prisma.project.upsert({
      where: {
        organizationId_code: {
          organizationId: acme.id,
          code: "ACME-OPS",
        },
      },
      update: {
        name: "Operations Revamp",
        description: "Internal operations redesign for Acme.",
        status: ProjectStatus.ACTIVE,
      },
      create: {
        organizationId: acme.id,
        code: "ACME-OPS",
        name: "Operations Revamp",
        description: "Internal operations redesign for Acme.",
        status: ProjectStatus.ACTIVE,
      },
    }),
    prisma.project.upsert({
      where: {
        organizationId_code: {
          organizationId: globex.id,
          code: "GLOBEX-RISK",
        },
      },
      update: {
        name: "Risk Register Cleanup",
        description: "Cross-functional risk remediation workstream.",
        status: ProjectStatus.DRAFT,
      },
      create: {
        organizationId: globex.id,
        code: "GLOBEX-RISK",
        name: "Risk Register Cleanup",
        description: "Cross-functional risk remediation workstream.",
        status: ProjectStatus.DRAFT,
      },
    }),
  ]);

  await prisma.invite.upsert({
    where: { token: "acme-finance-invite" },
    update: {
      organizationId: acme.id,
      email: "finance@acme.test",
      role: MembershipRole.ORG_MEMBER,
      status: InviteStatus.PENDING,
      invitedByUserId: owner.id,
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
    },
    create: {
      organizationId: acme.id,
      email: "finance@acme.test",
      role: MembershipRole.ORG_MEMBER,
      token: "acme-finance-invite",
      invitedByUserId: owner.id,
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
    },
  });

  await prisma.auditLog.create({
    data: {
      organizationId: acme.id,
      actorUserId: owner.id,
      action: "organization.seeded",
      targetType: "Organization",
      targetId: acme.id,
      metadata: JSON.stringify({ source: "seed" }),
    },
  }).catch(() => null);

  await prisma.auditLog.create({
    data: {
      organizationId: globex.id,
      actorUserId: globexOwner.id,
      action: "organization.seeded",
      targetType: "Organization",
      targetId: globex.id,
      metadata: JSON.stringify({ source: "seed" }),
    },
  }).catch(() => null);
}

main()
  .catch(async (error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
