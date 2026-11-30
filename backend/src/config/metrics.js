import { Registry, collectDefaultMetrics, Histogram, Gauge } from 'prom-client';
import { prisma } from './prisma.js';
import { simulationStatus } from '../incidents/simulation.js';

const registry = new Registry();
collectDefaultMetrics({ register: registry, prefix: 'rootx_' });
const duration = new Histogram({
  name: 'rootx_http_request_duration_seconds', help: 'RootX API request duration', labelNames: ['method', 'status'], registers: [registry],
});
new Gauge({
  name: 'rootx_active_incidents', help: 'Number of incidents awaiting resolution', registers: [registry],
  async collect() { this.set(await prisma.incident.count({ where: { status: { notIn: ['RESOLVED', 'CLOSED'] } } })); },
});
new Gauge({
  name: 'rootx_simulation_metric', help: 'Latest active scenario metric in its native unit',
  labelNames: ['scenario'], registers: [registry],
  async collect() {
    const state = await simulationStatus();
    this.reset();
    if (state.samples?.length) this.set({ scenario: state.scenarioId }, state.samples.at(-1).value);
  },
});

export function recordDuration(req, res, next) {
  const end = duration.startTimer();
  res.once('finish', () => end({ method: req.method, status: res.statusCode }));
  next();
}

export async function metrics(_req, res, next) {
  try { res.type(registry.contentType).send(await registry.metrics()); }
  catch (error) { next(error); }
}
