import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import { createDB } from '../scripts/local-db.mjs';

const origin = 'https://example.test';
const owner = { id: 'test-owner', email: 'admin@example.test' };
const viewer = { id: 'test-viewer', email: 'student@example.test' };
const draft = {
  name: '测试导师', school: '测试学院', major: '测试专业', title: '教授',
  degree: '专业学位', training: '示例培养类型', topics: ['方向一'], archived: false,
};

// Call the Worker directly. Each test starts with its own migrated in-memory database.
function client(db = createDB()) {
  const env = { DB: db, SITE_OWNER_EMAIL: owner.email };
  return async (user, path, status, { method = 'GET', body, headers = {} } = {}) => {
    const request = new Request(origin + path, {
      method,
      headers: {
        ...(user?.id && { 'oai-authenticated-user-id': user.id }),
        ...(user?.email && { 'oai-authenticated-user-email': user.email }),
        ...(method !== 'GET' && {
          'Content-Type': 'application/json',
          Origin: origin,
          'X-Requested-With': 'mentor-guide',
        }),
        ...headers,
      },
      body: JSON.stringify(body),
    });
    const response = await worker.fetch(request, env);
    assert.equal(response.status, status, method + ' ' + path + ' as ' + (user?.id ?? 'anonymous'));
    if (response.ok) return response.json();
  };
}

test('anonymous or incomplete identities cannot access records', async () => {
  const api = client();
  for (const user of [null, { id: owner.id }, { email: owner.email }]) {
    await api(user, '/api/mentors', 401);
    await api(user, '/api/admin/mentors', 401);
    await api(user, '/api/mentors', 401, { method: 'POST', body: draft });
  }
});

test('a viewer cannot claim admin rights or modify a mentor', async () => {
  const api = client();
  assert.equal((await api(viewer, '/api/session?role=admin', 200)).role, 'viewer');
  await api(viewer, '/api/admin/mentors?role=admin', 403);
  await api(viewer, '/api/mentors?role=admin', 403, {
    method: 'POST', body: { ...draft, role: 'admin', email: owner.email },
  });
  assert.equal((await api(owner, '/api/session', 200)).role, 'admin');
  const { mentor } = await api(owner, '/api/mentors', 201, { method: 'POST', body: draft });
  await api(viewer, '/api/mentors/' + mentor.id + '?role=admin', 403, {
    method: 'PUT', body: { ...draft, version: mentor.version, name: '未授权修改', role: 'admin' },
  });
  const { mentors } = await api(viewer, '/api/mentors', 200);
  assert.equal(mentors.find(row => row.id === mentor.id)?.name, draft.name);
  assert.equal(mentors.filter(row => row.name === draft.name).length, 1);
});

test('edits persist across requests and stale updates cannot overwrite them', async () => {
  const db = createDB();
  const api = client(db);
  const { mentor } = await api(owner, '/api/mentors', 201, { method: 'POST', body: draft });
  const path = '/api/mentors/' + mentor.id;
  const { mentor: edited } = await api(owner, path, 200, {
    method: 'PUT', body: { ...draft, version: mentor.version, name: '更新导师', topics: ['方向二'] },
  });
  assert.ok(edited.version > mentor.version);
  await api(owner, path, 409, { method: 'PUT', body: { ...draft, version: mentor.version } });
  const { mentors } = await client(db)(viewer, '/api/mentors', 200);
  const saved = mentors.find(row => row.id === mentor.id);
  assert.equal(saved?.name, '更新导师');
  assert.deepEqual(saved.topics, ['方向二']);
  assert.equal(saved.training, draft.training);
});

test('archived mentors stay in the admin list and can be restored', async () => {
  const api = client();
  const { mentor } = await api(owner, '/api/mentors', 201, { method: 'POST', body: draft });
  const path = '/api/mentors/' + mentor.id;
  const { mentor: archived } = await api(owner, path, 200, {
    method: 'PUT', body: { ...draft, version: mentor.version, archived: true },
  });
  const visible = async () => (await api(viewer, '/api/mentors', 200)).mentors.some(row => row.id === mentor.id);
  assert.equal(await visible(), false);
  const { mentors } = await api(owner, '/api/admin/mentors', 200);
  assert.equal(mentors.find(row => row.id === mentor.id)?.archived, true);
  await api(owner, path, 200, { method: 'PUT', body: { ...draft, version: archived.version } });
  assert.equal(await visible(), true);
});

test('invalid input and cross-origin writes leave the database unchanged', async () => {
  const api = client();
  const list = async () => (await api(owner, '/api/admin/mentors', 200)).mentors;
  const before = await list();
  for (const name of [undefined, '   ']) {
    await api(owner, '/api/mentors', 400, { method: 'POST', body: { ...draft, name } });
  }
  await api(owner, '/api/mentors', 403, {
    method: 'POST', body: draft, headers: { Origin: 'https://other.example.test' },
  });
  assert.deepEqual(await list(), before);
});

test('only the configured owner can bind the administrator account, which remains tied to its ID', async () => {
  const db=createDB();
  const api=client(db);
  assert.equal((await api(viewer,'/api/session',200)).role,'viewer');
  assert.equal((await api(owner,'/api/session',200)).role,'admin');
  const another={id:'different-user',email:owner.email};
  assert.equal((await api(another,'/api/session',200)).role,'viewer');
  await api(another,'/api/mentors',403,{method:'POST',body:draft});
  const response=await worker.fetch(new Request(origin+'/api/session',{headers:{
    'oai-authenticated-user-id':owner.id,'oai-authenticated-user-email':owner.email
  }}),{DB:db});
  assert.equal((await response.json()).role,'viewer');
});

test('example edits override the original, and hiding an example does not revive it',async()=>{
  const api=client();
  const {mentors}=await api(viewer,'/api/mentors',200);
  assert.deepEqual(new Set(mentors.map(m=>m.training)),new Set(['严厉型','放养型']));
  const first=mentors[0];
  const path='/api/mentors/'+first.id;
  const {mentor}=await api(owner,path,200,{method:'PUT',body:{...first,training:'自定义示例'}});
  assert.equal(mentor.training,'自定义示例');
  await api(owner,path,409,{method:'PUT',body:first});
  await api(owner,path,200,{method:'PUT',body:{...mentor,archived:true}});
  const active=await api(viewer,'/api/mentors',200);
  assert.equal(active.mentors.some(m=>m.id===first.id),false);
  const all=await api(owner,'/api/admin/mentors',200);
  assert.equal(all.mentors.filter(m=>m.id===first.id).length,1);
});

test('the service declines incomplete writes and does not expose preview-only routes',async()=>{
  const api=client();
  await api(owner,'/api/mentors',403,{method:'POST',body:draft,headers:{'X-Requested-With':''}});
  await api(owner,'/api/mentors',415,{method:'POST',body:draft,headers:{'Content-Type':'text/plain'}});
  await api(owner,'/api/mentors',400,{method:'POST',body:{...draft,topics:['x'.repeat(61)]}});
  await api(owner,'/api/mentors',400,{method:'POST',body:{...draft,archived:'false'}});
  await api(owner,'/preview-admin',404);
  await api(owner,'/preview-viewer',404);
});
