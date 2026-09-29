import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadTypeScript } from './helpers/load-typescript.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const enums = {
  MembershipRole: { ORG_MEMBER: 'ORG_MEMBER', ORG_ADMIN: 'ORG_ADMIN', ORG_OWNER: 'ORG_OWNER' },
  PlatformRole: { PLATFORM_ADMIN: 'PLATFORM_ADMIN', USER: 'USER' },
  ProjectStatus: { ACTIVE: 'ACTIVE', ARCHIVED: 'ARCHIVED' },
  Prisma: { PrismaClientKnownRequestError: class extends Error {} },
};
const policy = await loadTypeScript('src/lib/authorization/organization-policy.ts', { root, stubs: {
  '@prisma/client': enums,
}});

function fixture({ count = 1, missing = false, reloadMissing = false, failUpdate = false } = {}) {
  const calls = []; const tx = {}; const error = new Error('update unavailable'); let phase = 'before';
  const project = { id: 'project-1', organizationId: 'org-1', status: 'ACTIVE' };
  const repos = {
    findProjectByIdScoped: async (input, client) => { if (phase === 'after') assert.equal(client, tx); calls.push(['find', input.organizationId, input.projectId, phase]); return (missing || (reloadMissing && phase === 'after')) ? null : { ...project, status: phase === 'after' ? 'ARCHIVED' : project.status }; },
    updateProjectStatus: async (input, client) => { assert.equal(client, tx); calls.push(['update', input.organizationId, input.projectId, input.status]); if (failUpdate) throw error; if (count === 1) phase = 'after'; return { count }; },
  };
  const db = { async $transaction(fn) { return fn(tx); } };
  return { calls, repos, db, error, tx };
}
async function serviceFor(f) {
  return loadTypeScript('src/services/project-service.ts', { root, stubs: {
    '@prisma/client': enums,
    '@/lib/authorization/organization-policy': policy,
    '@/lib/db': { prisma: f.db },
    '@/repositories/project-repository': { ...f.repos, createProject: async () => ({ id: 'new' }), listProjectsByOrganization: async () => [] },
    '@/repositories/audit-log-repository': { createAuditLog: async (data,client) => { assert.equal(client,f.tx); assert.deepEqual(JSON.parse(JSON.stringify(data.metadata)),{from:'ACTIVE',to:'ARCHIVED'}); return f.calls.push(['audit', data.action]); } },
  }});
}
const input = { organizationId: 'org-1', projectId: 'project-1', actorUserId: 'admin-1', actorRole: 'ORG_ADMIN', nextStatus: 'ARCHIVED' };

test('successful status transition rereads updated row and audits once', async () => {
  const f = fixture(); const { transitionOrganizationProjectStatus } = await serviceFor(f);
  const result = await transitionOrganizationProjectStatus(input);
  assert.equal(result.status, 'ARCHIVED');
  assert.deepEqual(f.calls.map(call => call[0]), ['find', 'update', 'find', 'audit']);
});

test('zero-row update becomes conflict before stale reread or audit', async () => {
  const f = fixture({ count: 0 }); const { transitionOrganizationProjectStatus } = await serviceFor(f);
  await assert.rejects(transitionOrganizationProjectStatus(input), e => e.status === 409 && /before/.test(e.message));
  assert.deepEqual(f.calls.map(call => call[0]), ['find', 'update']);
});

test('missing scoped project returns not found without update', async () => {
  const f = fixture({ missing: true }); const { transitionOrganizationProjectStatus } = await serviceFor(f);
  await assert.rejects(transitionOrganizationProjectStatus(input), e => e.status === 404);
  assert.deepEqual(f.calls.map(call => call[0]), ['find']);
});

test('member cannot reach project status mutation', async () => {
  const f = fixture(); const { transitionOrganizationProjectStatus } = await serviceFor(f);
  await assert.rejects(transitionOrganizationProjectStatus({ ...input, actorRole: 'ORG_MEMBER' }), e => e.status === 403);
  assert.deepEqual(f.calls, []);
});

test('missing post-update reload refuses without audit',async()=>{
 const f=fixture({reloadMissing:true});const m=await serviceFor(f);
 await assert.rejects(m.transitionOrganizationProjectStatus(input),e=>e.status===500);
 assert.deepEqual(f.calls.map(x=>x[0]),['find','update','find']);
});
test('repository failure preserves identity and prevents reread and audit',async()=>{
 const f=fixture({failUpdate:true});const m=await serviceFor(f);
 await assert.rejects(m.transitionOrganizationProjectStatus(input),e=>e===f.error);
 assert.deepEqual(f.calls.map(x=>x[0]),['find','update']);
});
test('actual repository update predicate includes organization and id but no previous status',async()=>{
 const calls=[];const result={count:1};const db={project:{updateMany:async args=>{calls.push(args);return result;}}};
 const r=await loadTypeScript('src/repositories/project-repository.ts',{root,stubs:{'@prisma/client':enums,'@/lib/db':{prisma:db}}});
 assert.equal(await r.updateProjectStatus({organizationId:'org-1',projectId:'project-1',status:'ARCHIVED'},db),result);
 assert.deepEqual(JSON.parse(JSON.stringify(calls)),[{where:{id:'project-1',organizationId:'org-1'},data:{status:'ARCHIVED'}}]);
});
