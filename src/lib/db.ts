/**
 * This file owns Prisma client creation for the whole app.
 * It is called by repositories and test setup that need database access.
 * It calls Prisma Client generated from `prisma/schema.prisma`.
 * A junior engineer often creates a new Prisma client per request in development, which causes connection churn and noisy bugs.
 */
import { Prisma, PrismaClient } from "@prisma/client";
import { env } from "@/lib/env";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

function createPrismaClient() {
  return new PrismaClient({
    datasources: {
      db: {
        url: env.DATABASE_URL,
      },
    },
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export type DatabaseClient = PrismaClient | Prisma.TransactionClient;
