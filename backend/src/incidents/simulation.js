import { prisma } from '../config/prisma.js';
import { detectBreach, latencyRule } from './detection.js';

const key = 'slow-database-simulation';
const serviceName = 'orders-api';
const simulationEnabled = () => process.env.SIMULATION_MODE === 'true';

async function withSimulationLock(operation) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(16311725)`;
    return operation(tx);
  });
}

async function loadSimulation(tx) {
  return (await tx.systemConfig.findUnique({ where: { key } }))?.value;
}

export async function simulationStatus() {
  return { ...await loadSimulation(prisma), enabled: simulationEnabled() };
}

export async function startSimulation() {
  return withSimulationLock(async (tx) => {
    if ((await loadSimulation(tx))?.active) return false;
    const now = new Date().toISOString();
    const state = { active: true, incidentId: null, samples: [{ at: now, value: 145 }] };
    await tx.systemConfig.upsert({
      where: { key }, create: { key, value: state }, update: { value: state },
    });
    return true;
  });
}

export async function stopSimulation() {
  return withSimulationLock(async (tx) => {
    const state = await loadSimulation(tx);
    if (!state?.active) return;
    if (state.incidentId) {
      const resolvedAt = new Date();
      await tx.incident.update({
        where: { id: state.incidentId },
        data: {
          status: 'RESOLVED', resolvedAt,
          events: { create: { type: 'SIMULATION_RESET', message: 'Simulation reset by an operator.' } },
        },
      });
    }
    await tx.systemConfig.update({ where: { key }, data: { value: { ...state, active: false } } });
  });
}

export async function sampleAndDetect() {
  if (!simulationEnabled()) return;
  return withSimulationLock(async (tx) => {
    const state = await loadSimulation(tx);
    if (!state?.active) return;
    const now = Date.now();
    state.samples = [...state.samples.slice(-59), {
      at: new Date(now).toISOString(),
      value: 1450 + Math.floor(Math.random() * 250),
    }];
    const rule = await tx.detectionRule.findUnique({ where: { id: latencyRule.id } });
    const breach = detectBreach(rule, state.samples, now);
    if (breach && !state.incidentId) {
      const incident = await tx.incident.create({
        data: {
          title: 'Orders API latency above threshold',
          description: `Observed p95 latency of ${breach.value} ms (threshold ${breach.threshold} ms).`,
          source: 'detection',
          severity: rule.severity,
          scenario: 'slow-database',
          service: { connect: { name: serviceName } },
          events: { create: { type: 'THRESHOLD_BREACH', message: rule.name, metadata: breach } },
        },
      });
      state.incidentId = incident.id;
    }
    await tx.systemConfig.update({ where: { key }, data: { value: state } });
  });
}

export function startDetectionLoop() {
  if (!simulationEnabled()) return () => {};
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try { await sampleAndDetect(); }
    catch (error) { console.error('Simulation detection failed:', error.message); }
    finally { running = false; }
  }, 3000);
  return () => clearInterval(timer);
}
