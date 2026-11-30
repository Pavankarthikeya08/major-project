import { applySimulationRecovery, loadSimulation, withSimulationLock } from '../incidents/simulation.js';
import { defaultScenarioId, getScenario } from '../incidents/scenarios.js';
import { correlate, simulationActions } from '../investigation/analyze.js';

async function audit(tx, approval, action, userId, metadata) {
  await tx.auditLog.create({ data: {
    approvalId: approval.id, userId, action, entityType: 'incident', entityId: approval.incidentId, metadata,
  } });
}

export async function decideApproval(id, userId, decision) {
  return withSimulationLock(async (tx) => {
    const approval = await tx.remediationApproval.findUnique({ where: { id }, include: { incident: true } });
    if (approval?.status !== 'PENDING' || approval.incident.status !== 'AWAITING_APPROVAL') return false;
    await tx.remediationApproval.update({ where: { id }, data: {
      status: decision, ...(decision === 'APPROVED' && { approvedById: userId, approvedAt: new Date() }),
    } });
    await audit(tx, approval, decision, userId);
    await tx.incident.update({ where: { id: approval.incidentId }, data: {
      ...(decision !== 'APPROVED' && { status: 'ROOT_CAUSE_IDENTIFIED' }),
      events: { create: { type: `REMEDIATION_${decision}`, message: `Remediation ${decision.toLowerCase()}.` } },
    } });
    return true;
  });
}

export async function requestExecution(id, userId) {
  return withSimulationLock(async (tx) => {
    const approval = await tx.remediationApproval.findUnique({ where: { id }, include: { incident: true } });
    const state = await loadSimulation(tx);
    if (approval?.status !== 'APPROVED' || !approval.approvedById ||
      approval.incident.status !== 'AWAITING_APPROVAL' || !state?.active || state.incidentId !== approval.incidentId) return false;
    await audit(tx, approval, 'EXECUTION_REQUESTED', userId);
    await tx.incident.update({ where: { id: approval.incidentId }, data: {
      status: 'REMEDIATING', events: { create: { type: 'REMEDIATION_QUEUED', message: 'Approved simulation action queued.' } },
    } });
    return true;
  });
}

export async function executeRecovery(id) {
  if (process.env.SIMULATION_MODE !== 'true') throw new Error('Simulation mode disabled');
  await withSimulationLock(async (tx) => {
    const approval = await tx.remediationApproval.findUnique({ where: { id }, include: { incident: true } });
    if (approval?.status !== 'APPROVED' || !approval.approvedById || approval.incident.status !== 'REMEDIATING') return;
    const state = await loadSimulation(tx);
    const evidence = await tx.evidence.findMany({ where: { incidentId: approval.incidentId, investigationId: null } });
    const finding = correlate(evidence);
    if (!state?.active || state.incidentId !== approval.incidentId ||
      !simulationActions.has(approval.actionKey) || finding?.action !== approval.actionKey) throw new Error('Action is not applicable');
    const scenario = getScenario(state.scenarioId ?? defaultScenarioId);
    const rule = await tx.detectionRule.findUniqueOrThrow({ where: { id: scenario.rule.id } });
    const value = scenario.baseline;
    const verified = value <= rule.threshold;
    const result = { verified, value, threshold: rule.threshold, unit: scenario.unit };
    if (verified) await applySimulationRecovery(tx, state, value);
    await tx.remediationApproval.update({ where: { id }, data: { status: 'EXECUTED', executedAt: new Date(), result } });
    await audit(tx, approval, 'EXECUTED', null, result);
    await tx.incident.update({ where: { id: approval.incidentId }, data: {
      status: verified ? 'RESOLVED' : 'ROOT_CAUSE_IDENTIFIED', ...(verified && { resolvedAt: new Date() }),
      events: { create: {
        type: verified ? 'RECOVERY_VERIFIED' : 'RECOVERY_FAILED',
        message: verified ? 'Recovery sample is within the threshold.' : 'Recovery sample remains outside the threshold.',
        metadata: result,
      } },
    } });
  });
}

export async function failRecovery(id) {
  await withSimulationLock(async (tx) => {
    const approval = await tx.remediationApproval.findUnique({ where: { id }, include: { incident: true } });
    if (approval?.status !== 'APPROVED' || approval.incident.status !== 'REMEDIATING') return;
    await tx.remediationApproval.update({ where: { id }, data: { status: 'CANCELLED', result: { verified: false } } });
    await audit(tx, approval, 'EXECUTION_FAILED', null);
    await tx.incident.update({ where: { id: approval.incidentId }, data: {
      status: 'ROOT_CAUSE_IDENTIFIED', events: { create: { type: 'RECOVERY_FAILED', message: 'Simulation action failed after retries.' } },
    } });
  });
}
