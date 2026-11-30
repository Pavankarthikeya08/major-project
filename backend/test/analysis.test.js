import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectBreach } from '../src/incidents/detection.js';
import { correlate } from '../src/investigation/analyze.js';

test('detection respects thresholds, time windows, and disabled rules', () => {
  const now = Date.parse('2026-11-30T10:00:00Z');
  const rule = { enabled: true, metric: 'CPU', threshold: 85, operator: '>', windowSecs: 10 };
  const point = (ms, value) => ({ at: new Date(now + ms).toISOString(), value });
  assert.equal(detectBreach(rule, [point(-20_000, 98), point(1, 99), point(0, 85)], now), null);
  assert.equal(detectBreach(rule, [point(-100, 92)], now).value, 92);
  assert.equal(detectBreach({ ...rule, enabled: false }, [point(-100, 92)], now), null);
});

test('a correlation finding requires matching trace and corroborating telemetry', () => {
  const row = (type, payload) => ({ id: type, type, payload, observedAt: '2026-11-30T10:00:00Z' });
  const rows = [
    row('LOG', { code: 'CACHE_EVICTIONS', traceId: 'same' }),
    row('TRACE', { span: 'cache.get', traceId: 'same' }),
    row('METRIC', { value: 95, threshold: 85 }),
    row('REDIS', { evictions: 30, hitRatePct: 41 }),
  ];
  const finding = correlate(rows);
  assert.equal(finding.action, 'RESTORE_CACHE_HEADROOM');
  assert.deepEqual(finding.evidenceIds, ['LOG', 'TRACE', 'METRIC', 'REDIS']);
  assert.ok(finding.confidence >= 0 && finding.confidence <= 100);
  assert.equal(correlate(rows.slice(0, 3)), null);
  rows[1].payload.traceId = 'other';
  assert.equal(correlate(rows), null);
});

test('failed recovery persists the observation and keeps the simulation active', async () => {
  const { applySimulationRecovery } = await import('../src/incidents/simulation.js');
  let stored;
  const tx = { systemConfig: { update: async ({ data }) => { stored = data.value; } } };
  const state = { active: true, incidentId: 'incident', samples: [{ at: new Date().toISOString(), value: 99 }] };
  await applySimulationRecovery(tx, state, 45, false);
  assert.equal(stored.samples.at(-1).value, 45);
  assert.equal(stored.active, true);
  await applySimulationRecovery(tx, stored, 20, true);
  assert.equal(stored.samples.at(-1).value, 20);
  assert.equal(stored.active, false);
});
