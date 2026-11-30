export const latencyRule = {
  id: 'orders-p95-latency',
  name: 'Orders API latency',
  metric: 'p95_latency_ms',
  operator: '>',
  threshold: 1000,
  windowSecs: 60,
  severity: 'HIGH',
};

export function detectBreach(rule, samples, now) {
  if (!rule?.enabled || rule.operator !== '>') return null;
  const oldest = now - rule.windowSecs * 1000;
  const sample = samples.findLast(({ at, value }) =>
    Date.parse(at) >= oldest && Date.parse(at) <= now && value > rule.threshold,
  );
  return sample ? { metric: rule.metric, threshold: rule.threshold, ...sample } : null;
}
