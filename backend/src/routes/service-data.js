import { prisma } from '../config/prisma.js';
import { simulationStatus } from '../incidents/simulation.js';
import { getScenario } from '../incidents/scenarios.js';

export async function simulateOverview() {
  const [services, simulation] = await Promise.all([
    prisma.service.findMany({ orderBy: { displayName: 'asc' } }), simulationStatus(),
  ]);
  const affected = getScenario(simulation.scenarioId);
  return { services: services.map((service) => ({
    ...service,
    health: simulation.enabled && simulation.active && service.name === affected?.service ? 'degraded' : 'healthy',
  })), simulation };
}
