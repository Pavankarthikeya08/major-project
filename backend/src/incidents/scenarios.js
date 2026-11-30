export const defaultScenarioId = 'slow-database';

const scenarios = new Map([
  [defaultScenarioId, {
    id: defaultScenarioId,
    label: 'Database slowdown',
    service: 'orders-api',
    chartTitle: 'Orders API latency',
    unit: 'ms',
    baseline: 145,
    range: [1450, 1700],
    title: 'Orders API latency above threshold',
    rule: {
      id: 'orders-p95-latency', name: 'Orders API latency', metric: 'p95_latency_ms',
      operator: '>', threshold: 1000, windowSecs: 60, severity: 'HIGH',
    },
  }],
  ['redis-memory', {
    id: 'redis-memory',
    label: 'Redis memory pressure',
    service: 'redis-cache',
    chartTitle: 'Redis memory utilization',
    unit: '%',
    baseline: 42,
    range: [91, 98],
    title: 'Redis memory above threshold',
    rule: {
      id: 'redis-memory-utilization', name: 'Redis memory utilization', metric: 'redis_memory_pct',
      operator: '>', threshold: 85, windowSecs: 60, severity: 'MEDIUM',
    },
  }],
]);

export function getScenario(id) {
  return scenarios.get(id);
}

export const scenarioRules = Array.from(scenarios.values(), ({ rule }) => rule);
export const scenarioOptions = Array.from(scenarios.values(), ({ id, label, chartTitle, unit }) =>
  ({ id, label, chartTitle, unit }));

for (const [id, label, service, chartTitle, unit, baseline, range, ruleId, metric, threshold, severity] of [
  ['api-deployment', 'API failure after deployment', 'api-gateway', 'HTTP 5xx rate', '%', 1, [16, 29], 'api-5xx', 'error_rate_pct', 5, 'HIGH'],
  ['high-cpu', 'High CPU', 'orders-api', 'Application CPU', '%', 21, [91, 98], 'app-cpu', 'cpu_pct', 85, 'HIGH'],
  ['db-connections', 'Database connection exhaustion', 'postgres-primary', 'Connection pool utilization', '%', 23, [95, 100], 'db-pool', 'db_pool_pct', 90, 'CRITICAL'],
]) {
  const rule = { id: ruleId, name: chartTitle, metric, operator: '>', threshold, windowSecs: 60, severity };
  const scenario = { id, label, service, chartTitle, unit, baseline, range, title: label, rule };
  scenarios.set(id, scenario);
  scenarioRules.push(rule);
  scenarioOptions.push({ id, label, chartTitle, unit });
}
