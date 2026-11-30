import { withSimulationLock } from '../incidents/simulation.js';
import { correlate } from './analyze.js';
import { collectEvidence } from './collect.js';
import { chooseTools, makeProvider, summarize } from './provider.js';

export async function requestInvestigation(incidentId, question) {
  return withSimulationLock(async (tx) => {
    const incident = await tx.incident.findUnique({ where: { id: incidentId } });
    if (!incident || !['OPEN', 'ROOT_CAUSE_IDENTIFIED'].includes(incident.status)) return null;
    const run = await tx.investigation.create({ data: { incidentId, question } });
    await tx.incident.update({ where: { id: incidentId }, data: {
      status: 'INVESTIGATING',
      events: { create: { type: 'INVESTIGATION_QUEUED', message: 'Investigation queued', metadata: { investigationId: run.id } } },
    } });
    return run;
  });
}

export async function cancelInvestigation(id) {
  return withSimulationLock(async (tx) => {
    const run = await tx.investigation.findUnique({ where: { id } });
    if (!run || !['QUEUED', 'RUNNING'].includes(run.status)) return false;
    await tx.investigation.update({ where: { id }, data: { status: 'CANCELLED', completedAt: new Date() } });
    await tx.incident.update({ where: { id: run.incidentId }, data: {
      status: 'OPEN', events: { create: { type: 'INVESTIGATION_CANCELLED', message: 'Investigation cancelled' } },
    } });
    return true;
  });
}

export async function investigate(id) {
  const run = await withSimulationLock(async (tx) => {
    const record = await tx.investigation.findUnique({ where: { id } });
    if (!record || !['QUEUED', 'RUNNING'].includes(record.status)) return null;
    return tx.investigation.update({ where: { id }, data: { status: 'RUNNING', startedAt: new Date(), errorMessage: null } });
  });
  if (!run) return;
  const provider = await makeProvider();
  const timeoutMs = Number(process.env.INVESTIGATION_TIMEOUT_MS || 45_000);
  const signal = AbortSignal.timeout(Number.isInteger(timeoutMs) ? Math.max(1000, Math.min(timeoutMs, 90_000)) : 45_000);
  const evidence = await collectEvidence(run.incidentId,
    (names) => chooseTools(provider, run.question, names, signal), signal,
    (tool, count) => withSimulationLock(async (tx) => {
      const active = await tx.investigation.findUnique({ where: { id }, select: { status: true } });
      if (active?.status !== 'RUNNING') throw new Error('Investigation is no longer active.');
      await tx.incidentEvent.create({ data: {
        incidentId: run.incidentId, type: 'TOOL_RESULT',
        message: `${tool} returned ${count} evidence record(s).`,
        metadata: { investigationId: id, tool, count },
      } });
    }),
  );
  const finding = correlate(evidence);
  const model = await summarize(provider, finding, evidence, run.question, signal);
  await withSimulationLock(async (tx) => {
    const current = await tx.investigation.findUnique({ where: { id } });
    if (current.status !== 'RUNNING') return;
    const incidentId = run.incidentId;
    if (evidence.length) await tx.evidence.createMany({ data: evidence.map(({ type, source, summary, observedAt, payload }) => ({
      incidentId, investigationId: id, type, source, summary, observedAt: new Date(observedAt), payload,
    })) });
    if (finding) {
      await tx.rootCause.create({ data: {
        incidentId, investigationId: id, title: finding.title, explanation: finding.explanation,
        confidence: finding.confidence, confidenceReason: finding.confidenceReason, primary: true,
        evidenceLinks: { create: finding.evidenceIds.map((evidenceId) => ({ evidenceId })) },
      } });
      await tx.recommendation.create({ data: {
        incidentId, investigationId: id, actionKey: finding.action, title: finding.action.replaceAll('_', ' '),
        description: 'Apply the corresponding recovery action to the incident simulator.',
        reason: finding.explanation, expectedOutcome: 'A new metric sample is at or below the trigger threshold.',
        riskLevel: 'LOW', sideEffects: 'Ends the active scenario after successful verification.', evidenceIds: finding.evidenceIds,
      } });
      await tx.remediationApproval.create({ data: { incidentId, actionKey: finding.action, reason: finding.explanation } });
    }
    await tx.investigation.update({ where: { id }, data: {
      status: 'COMPLETED', completedAt: new Date(), provider: model ? 'gemini' : 'deterministic',
    } });
    await tx.incident.update({ where: { id: incidentId }, data: {
      status: finding ? 'AWAITING_APPROVAL' : 'OPEN',
      events: { create: {
        type: 'INVESTIGATION_COMPLETED', message: finding ? finding.title : 'Insufficient evidence to identify a cause.',
        metadata: { investigationId: id, ...(model && { geminiSummary: model.summary, modelEvidenceIds: model.evidenceIds }) },
      } },
    } });
  });
}

export async function failInvestigation(id) {
  await withSimulationLock(async (tx) => {
    const run = await tx.investigation.findUnique({ where: { id } });
    if (!run || !['RUNNING', 'QUEUED'].includes(run.status)) return;
    await tx.investigation.update({ where: { id }, data: {
      status: 'FAILED', completedAt: new Date(), errorMessage: 'Investigation failed after retries.',
    } });
    await tx.incident.update({ where: { id: run.incidentId }, data: {
      status: 'OPEN', events: { create: { type: 'INVESTIGATION_FAILED', message: 'Investigation failed after retries.' } },
    } });
  });
}
