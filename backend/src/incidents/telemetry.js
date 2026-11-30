import { randomUUID } from 'node:crypto';

const conditions = {
  'slow-database': ['DB_QUERY_TIMEOUT', 'db.query', 'Slow query in orders lookup', { cpuPct: 93, queryLatencyMs: 1390, slowQueries: [{ fingerprint: 'orders-by-customer', durationMs: 1390 }], poolPct: 54 }, null, 'Changed orders lookup'],
  'redis-memory': ['CACHE_EVICTIONS', 'cache.get', 'Cache eviction rate increased', null, { evictions: 140, hitRatePct: 42 }, null],
  'api-deployment': ['HANDLER_EXCEPTION', 'http.handler', 'Order response serialization raised an exception', null, null, 'Changed order response serializer'],
  'high-cpu': ['WORKER_BUSY', 'worker.batch', 'Batch process exceeded its compute budget', null, null, null],
  'db-connections': ['POOL_TIMEOUT', 'db.acquire', 'Connection pool wait timed out', { cpuPct: 41, queryLatencyMs: 26, availableConnections: 0, pendingRequests: 32 }, null, null],
};

export async function captureTelemetry(tx, incident, scenario, samples, breach, startedAt) {
  const [code, span, message, db, redis, release] = conditions[scenario.id];
  const traceId = randomUUID();
  const observedAt = breach.at;
  const value = breach.value;
  const observations = [
    ['METRIC', 'simulator.metrics', scenario.chartTitle, { ...breach, samples, unit: scenario.unit, baseline: scenario.baseline }],
    ['LOG', 'simulator.logs', message, { code, severity: 'ERROR', message, traceId }],
    ['TRACE', 'simulator.traces', `Slow or failed span: ${span}`, { traceId, span, status: 'ERROR', durationMs: Math.max(value, 120), service: scenario.service }],
  ];
  if (db) observations.push(['DATABASE', 'simulator.database', 'Database snapshot', { ...db, ...(code === 'POOL_TIMEOUT' && { poolPct: value }) }]);
  if (redis) observations.push(['REDIS', 'simulator.redis', 'Cache snapshot', { ...redis, memoryPct: value }]);
  if (release) {
    const deployment = await tx.deployment.create({ data: {
      serviceId: incident.serviceId, summary: release, version: `sim-${incident.id.slice(-8)}`, deployedAt: new Date(startedAt),
    } });
    observations.push(['DEPLOYMENT', 'simulator.deployments', release, {
      deploymentId: deployment.id, version: deployment.version, deployedAt: deployment.deployedAt.toISOString(),
    }]);
  }
  await tx.evidence.createMany({ data: observations.map(([type, source, summary, payload]) => ({
    incidentId: incident.id, type, source, summary, observedAt: new Date(observedAt), payload,
  })) });
}
