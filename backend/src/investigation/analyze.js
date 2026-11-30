const hypotheses = [
  { code: 'DB_QUERY_TIMEOUT', span: 'db.query', title: 'Slow Orders database query', action: 'ROLLBACK_ORDERS_QUERY',
    explanation: 'The slow query fingerprint corroborates the timeout. A release changed the orders lookup shortly before detection.',
    confirms: (p) => p.DATABASE?.slowQueries?.length && p.DEPLOYMENT },
  { code: 'CACHE_EVICTIONS', span: 'cache.get', title: 'Redis eviction pressure', action: 'RESTORE_CACHE_HEADROOM',
    explanation: 'Evictions and a low cache hit rate corroborate memory pressure.',
    confirms: (p) => p.REDIS?.evictions > 0 && p.REDIS.hitRatePct < 60 },
  { code: 'HANDLER_EXCEPTION', span: 'http.handler', title: 'API handler failure following a release', action: 'ROLLBACK_API_RELEASE',
    explanation: 'The handler exception shares a trace with failing requests and follows a deployment.',
    confirms: (p) => p.DEPLOYMENT },
  { code: 'WORKER_BUSY', span: 'worker.batch', title: 'CPU saturated by the batch worker', action: 'PAUSE_BATCH_WORKER',
    explanation: 'The batch span exceeded its budget while application CPU was above its threshold.',
    confirms: (p) => p.METRIC?.metric === 'cpu_pct' },
  { code: 'POOL_TIMEOUT', span: 'db.acquire', title: 'Database connection pool exhausted', action: 'RECYCLE_SIMULATED_POOL',
    explanation: 'No connections were available, and queued requests corroborate the acquisition timeout.',
    confirms: (p) => p.DATABASE?.availableConnections === 0 && p.DATABASE.pendingRequests > 0 },
];

export const simulationActions = new Map(hypotheses.map((item) => [item.action, item]));

export function correlate(evidence) {
  const p = Object.fromEntries(evidence.map(({ type, payload }) => [type, payload]));
  const metricBreached = p.METRIC?.value > p.METRIC?.threshold;
  const matchingTrace = p.LOG?.traceId && p.LOG.traceId === p.TRACE?.traceId;
  const hypothesis = hypotheses.find((item) => item.code === p.LOG?.code && item.span === p.TRACE?.span);
  if (!metricBreached || !matchingTrace || !hypothesis?.confirms(p)) return null;

  const byType = new Map(evidence.map((row) => [row.type, row]));
  const onset = new Date(byType.get('METRIC').observedAt).getTime();
  const aligned = ['TRACE', 'LOG'].every((type) =>
    Math.abs(onset - new Date(byType.get(type).observedAt).getTime()) <= 30_000);
  const deployedAt = Date.parse(p.DEPLOYMENT?.deployedAt);
  if (p.DEPLOYMENT && !(deployedAt <= onset && onset - deployedAt <= 300_000)) return null;

  const independent = byType.size;
  const confidence = 25 + 25 + 15 + Math.min(independent * 4, 20) + (aligned ? 10 : 0);
  return {
    ...hypothesis, confidence, evidenceIds: evidence.map(({ id }) => id),
    confidenceReason: `Threshold breach (+25), trace/log match (+25), corroborating signal (+15), ${independent} evidence types (+${Math.min(independent * 4, 20)}), timing (+${aligned ? 10 : 0}).`,
  };
}
