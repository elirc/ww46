/**
 * This script rebuilds the local SQLite database from the Prisma schema and reseeds demo data.
 * It is called by `package.json#db:push` and `package.json#db:reset`.
 * It calls Prisma CLI commands plus `prisma/seed.ts`.
 * A junior engineer often leaves setup as a sequence of manual shell commands, which makes the project harder to reproduce on a clean machine.
 */
import { execSync } from "node:child_process";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDir, "..");
const prismaDir = path.join(projectRoot, "prisma");
const databasePath = path.join(prismaDir, "dev.db");
const journalPath = `${databasePath}-journal`;
const initSqlPath = path.join(prismaDir, "init.sql");

function run(command: string) {
  execSync(command, {
    cwd: projectRoot,
    stdio: "inherit",
  });
}

function capture(command: string) {
  return execSync(command, {
    cwd: projectRoot,
    stdio: "pipe",
  }).toString();
}

if (existsSync(databasePath)) {
  rmSync(databasePath, { force: true });
}

if (existsSync(journalPath)) {
  rmSync(journalPath, { force: true });
}

run("corepack pnpm exec prisma generate");

const initSql = capture(
  "corepack pnpm exec prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script",
);

writeFileSync(initSqlPath, initSql, "utf8");

run('corepack pnpm exec prisma db execute --file prisma/init.sql --url "file:./prisma/dev.db"');
run("corepack pnpm exec tsx prisma/seed.ts");
