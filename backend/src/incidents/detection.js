export function detectBreach(rule, samples, now) {
  if (!rule?.enabled || rule.operator !== '>') return null;
  const oldest = now - rule.windowSecs * 1000;
  const sample = samples.findLast(({ at, value }) =>
    Date.parse(at) >= oldest && Date.parse(at) <= now && value > rule.threshold,
  );
  return sample ? { metric: rule.metric, threshold: rule.threshold, ...sample } : null;
}
