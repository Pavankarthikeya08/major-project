import { prisma } from '../config/prisma.js';
import { captureTelemetry } from './telemetry.js';
import { detectBreach } from './detection.js';
import { defaultScenarioId, getScenario, scenarioOptions } from './scenarios.js';

// Preserve the storage key used by existing database slowdown runs.
const key = 'slow-database-simulation';
const simulationEnabled = () => process.env.SIMULATION_MODE === 'true';

export async function withSimulationLock(operation) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(16311725)`;
    return operation(tx);
  });
}

export async function loadSimulation(tx) {
  return (await tx.systemConfig.findUnique({ where: { key } }))?.value;
}

export async function simulationStatus() {
  const state = await loadSimulation(prisma);
  return {
    ...state,
    scenarioId: state?.scenarioId ?? defaultScenarioId,
    availableScenarios: scenarioOptions,
    enabled: simulationEnabled(),
  };
}

export async function startSimulation(scenario) {
  return withSimulationLock(async (tx) => {
    if ((await loadSimulation(tx))?.active) return false;
    const now = new Date().toISOString();
    const state = {
      active: true, startedAt: now, incidentId: null, scenarioId: scenario.id,
      samples: [{ at: now, value: scenario.baseline }],
    };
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
      await tx.investigation.updateMany({
        where: { incidentId: state.incidentId, status: { in: ['QUEUED', 'RUNNING'] } },
        data: { status: 'CANCELLED', completedAt: new Date() },
      });
      await tx.remediationApproval.updateMany({
        where: { incidentId: state.incidentId, status: { in: ['PENDING', 'APPROVED'] } },
        data: { status: 'CANCELLED' },
      });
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
    const scenario = getScenario(state.scenarioId ?? defaultScenarioId);
    const [min, max] = scenario.range;
    const now = Date.now();
    state.samples = [...state.samples.slice(-59), {
      at: new Date(now).toISOString(),
      value: min + Math.floor(Math.random() * (max - min + 1)),
    }];
    const rule = await tx.detectionRule.findUnique({ where: { id: scenario.rule.id } });
    const breach = detectBreach(rule, state.samples, now);
    if (breach && !state.incidentId) {
      const incident = await tx.incident.create({
        data: {
          title: scenario.title,
          description: `${rule.name} measured ${breach.value} ${scenario.unit} (threshold ${breach.threshold} ${scenario.unit}).`,
          source: 'detection',
          status: 'INVESTIGATING',
          investigations: { create: {} },
          severity: rule.severity,
          scenario: scenario.id,
          service: { connect: { name: scenario.service } },
          events: { create: { type: 'THRESHOLD_BREACH', message: rule.name, metadata: { ...breach, unit: scenario.unit } } },
        },
      });
      await captureTelemetry(tx, incident, scenario, state.samples, breach, state.startedAt ?? state.samples[0].at);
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

export async function applySimulationRecovery(tx, state, value, verified) {
  const samples = [...state.samples.slice(-59), { at: new Date().toISOString(), value }];
  await tx.systemConfig.update({ where: { key }, data: { value: { ...state, samples, active: !verified } } });
}
