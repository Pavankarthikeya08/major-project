import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { io } from 'socket.io-client';

const apiUrl = process.env.ROOTX_TEST_URL;
const password = process.env.SEED_ADMIN_PASSWORD;
assert.ok(apiUrl && password, 'Set ROOTX_TEST_URL and SEED_ADMIN_PASSWORD for an isolated, seeded test instance.');
let token;
async function request(path, method = 'GET', body) {
  return fetch(new URL(`/api${path}`, apiUrl), {
    method, headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body), signal: AbortSignal.timeout(5000),
  });
}

async function until(get, accept, label) {
  for (let attempt = 0; attempt < 80; attempt++) {
    const value = await get();
    if (accept(value)) return value;
    await delay(250);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

assert.equal((await request('/incidents')).status, 401);
const login = await request('/auth/login', 'POST', { email: process.env.SEED_ADMIN_EMAIL || 'admin@rootx.local', password });
assert.equal(login.status, 200);
({ token } = await login.json());
const socket = io(apiUrl, { auth: { token }, autoConnect: false });
let receivedUpdate = false;
socket.on('rootx:change', () => { receivedUpdate = true; });
socket.connect();
const adminToken = token;
const viewerPassword = 'isolated-viewer-password';
const viewerEmail = `viewer-${Date.now()}@rootx.local`;
assert.equal((await request('/accounts', 'POST', {
  name: 'Integration Viewer', email: viewerEmail, password: viewerPassword, role: 'VIEWER',
})).status, 201);
const viewer = await request('/auth/login', 'POST', { email: viewerEmail, password: viewerPassword });
assert.equal(viewer.status, 200);
({ token } = await viewer.json());
assert.equal((await request('/incidents')).status, 200);
assert.equal((await request('/accounts')).status, 403);
assert.equal((await request('/simulation/trigger', 'POST', { scenario: 'slow-database' })).status, 403);
token = adminToken;
const detail = async (id) => (await (await request(`/incidents/${id}`)).json()).incident;

try {
  for (const scenario of ['slow-database', 'redis-memory', 'api-deployment', 'high-cpu', 'db-connections']) {
    const trigger = () => request('/simulation/trigger', 'POST', { scenario });
    assert.deepEqual((await Promise.all([trigger(), trigger()])).map((r) => r.status).sort(), [202, 409]);
    const simulation = await until(async () => (await request('/simulation/status')).json(), (item) => item.incidentId, scenario);
    const incident = await until(() => detail(simulation.incidentId),
      (item) => ['AWAITING_APPROVAL', 'OPEN'].includes(item?.status), 'investigation');
    assert.equal(incident.status, 'AWAITING_APPROVAL', JSON.stringify(incident.investigations));
    assert.equal(incident.investigations[0].provider, 'deterministic');
    assert.ok(incident.rootCauses[0].evidenceLinks.length >= 3);
    assert.ok(incident.events.some((event) => event.type === 'TOOL_RESULT' && event.metadata.count > 0));
    assert.ok(incident.evidence.some(({ type }) => type === 'TRACE'));
    const investigation = await (await request(`/investigations/${incident.investigations[0].id}`)).json();
    assert.ok(investigation.investigation.evidence.length >= 3);
    const path = `/remediations/${incident.approvals[0].id}`;
    assert.equal((await request(`${path}/execute`, 'POST', {})).status, 409);

    if (scenario === 'redis-memory') {
      assert.equal((await request(`${path}/reject`, 'POST', {})).status, 204);
      const reply = await request(`/incidents/${incident.id}/investigate`, 'POST', { question: 'Why is Redis evicting keys?' });
      assert.equal(reply.status, 202);
      const reopened = await until(() => detail(incident.id), (item) => item.status === 'AWAITING_APPROVAL', 'retry after rejection');
      assert.equal(reopened.approvals.length, 2);
      await approveAndExecute(`/remediations/${reopened.approvals[0].id}`);
    } else await approveAndExecute(path);
    const resolved = await until(() => detail(incident.id), (item) => item.status === 'RESOLVED', 'recovery');
    assert.equal(resolved.approvals[0].result.verified, true);
    assert.ok(resolved.events.some(({ type }) => type === 'RECOVERY_VERIFIED'));
    assert.deepEqual(resolved.approvals[0].auditLogs.map(({ action }) => action), ['APPROVED', 'EXECUTION_REQUESTED', 'EXECUTED']);
    console.log(`Verified ${scenario}`);
  }
  const overview = await (await request('/incident-overview')).json();
  assert.equal(overview.activeCount, 0);
  assert.ok(overview.resolvedCount >= 5);
  assert.ok(overview.averageResolutionSeconds > 0);
  assert.ok(receivedUpdate, 'Socket.IO should receive a change notification');
} finally {
  socket.disconnect();
}

async function approveAndExecute(path) {
  assert.equal((await request(`${path}/approve`, 'POST', {})).status, 204);
  assert.equal((await request(`${path}/execute`, 'POST', {})).status, 202);
}
