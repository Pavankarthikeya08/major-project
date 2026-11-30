import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { simulateOverview } from './service-data.js';
import { requestInvestigation, cancelInvestigation } from '../investigation/run.js';
import { decideApproval, requestExecution } from '../remediation/workflow.js';

const router = Router();
const operator = requireRoles('ADMIN', 'ENGINEER');
const admin = requireRoles('ADMIN');
const route = (handler) => (req, res, next) => Promise.resolve(handler(req, res)).catch(next);
const issue = (res, status, error) => res.status(status).json({ error });
const severity = z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
const status = z.enum(['OPEN', 'INVESTIGATING', 'ROOT_CAUSE_IDENTIFIED', 'AWAITING_APPROVAL', 'REMEDIATING', 'RESOLVED', 'CLOSED']);
const listSchema = z.object({ status: status.optional(), severity: severity.optional(), serviceId: z.string().max(100).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1) });
const manualSchema = z.object({ title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(3).max(2000), serviceId: z.string().max(100), severity });
const questionSchema = z.object({ question: z.string().trim().min(1).max(1000).optional() });
const ruleSchema = z.object({ threshold: z.number().finite().nonnegative().max(100000),
  windowSecs: z.number().int().min(3).max(3600), severity, enabled: z.boolean() }).partial();
const simulationOnly = (_req, res, next) => process.env.SIMULATION_MODE === 'true'
  ? next() : issue(res, 403, 'Simulation mode is disabled.');

router.use(authenticate);
router.get('/incidents', route(async (req, res) => {
  const query = listSchema.safeParse(req.query);
  if (!query.success) return issue(res, 400, 'Invalid incident filters.');
  const { page, ...where } = query.data;
  const [incidents, total] = await Promise.all([
    prisma.incident.findMany({ where, skip: (page - 1) * 25, take: 25,
      orderBy: { openedAt: 'desc' }, include: { service: { select: { displayName: true } } } }),
    prisma.incident.count({ where }),
  ]);
  res.json({ incidents, page, total });
}));
router.post('/incidents', operator, route(async (req, res) => {
  const input = manualSchema.safeParse(req.body);
  if (!input.success) return issue(res, 400, 'Enter a title, description, service and severity.');
  if (!await prisma.service.findUnique({ where: { id: input.data.serviceId } })) return issue(res, 404, 'Service not found.');
  const incident = await prisma.incident.create({ data: { ...input.data,
    events: { create: { type: 'MANUAL_INCIDENT', message: 'Incident opened by an operator.' } },
  } });
  res.status(201).json({ incident });
}));
router.patch('/incidents/:id', operator, route(async (req, res) => {
  if (req.body?.status !== 'CLOSED') return issue(res, 400, 'Only resolved incidents can be closed.');
  const changed = await prisma.incident.updateMany({ where: { id: req.params.id, status: 'RESOLVED' }, data: { status: 'CLOSED' } });
  if (!changed.count) return issue(res, 409, 'Incident is not resolved.');
  res.status(204).end();
}));
router.post('/incidents/:id/investigate', operator, route(async (req, res) => {
  const input = questionSchema.safeParse(req.body ?? {});
  if (!input.success) return issue(res, 400, 'Question must be 1–1000 characters.');
  const investigation = await requestInvestigation(req.params.id, input.data.question);
  if (!investigation) return issue(res, 409, 'Incident is unavailable for investigation.');
  res.status(202).json({ investigation });
}));
router.get('/investigations/:id', route(async (req, res) => {
  const investigation = await prisma.investigation.findUnique({
    where: { id: req.params.id }, include: { incident: { include: { service: true, events: { orderBy: { createdAt: 'asc' } } } }, evidence: true, rootCauses: { include: { evidenceLinks: true } }, recommendations: true },
  });
  if (!investigation) return issue(res, 404, 'Investigation not found.');
  const { incident, rootCauses, recommendations } = investigation;
  const primary = rootCauses.find((cause) => cause.primary);
  res.json({ investigation, report: {
    incident_summary: incident.description,
    investigation_summary: primary?.explanation ?? investigation.errorMessage ?? investigation.status,
    primary_root_cause: primary?.title ?? null,
    root_causes: rootCauses.map(({ title, explanation, evidenceLinks }) => ({
      title, explanation, evidence_ids: evidenceLinks.map(({ evidenceId }) => evidenceId),
    })),
    confidence_score: primary?.confidence ?? null,
    supporting_evidence: primary?.evidenceLinks.map(({ evidenceId }) => evidenceId) ?? [],
    contradictory_evidence: [],
    affected_services: [incident.service.name],
    timeline: incident.events,
    recommendations,
    severity: incident.severity,
    remediation_actions: recommendations.map(({ actionKey }) => actionKey),
    additional_investigation_needed: !primary,
  } });
}));
router.post('/investigations/:id/cancel', operator, route(async (req, res) => {
  if (!await cancelInvestigation(req.params.id)) return issue(res, 409, 'Investigation is not active.');
  res.status(204).end();
}));
router.get('/remediations', route(async (_req, res) => {
  const approvals = await prisma.remediationApproval.findMany({
    take: 50, orderBy: { createdAt: 'desc' }, include: { incident: { select: { id: true, title: true, status: true } } },
  });
  res.json({ approvals });
}));
router.get('/remediations/:id', route(async (req, res) => {
  const approval = await prisma.remediationApproval.findUnique({ where: { id: req.params.id }, include: { auditLogs: { orderBy: { createdAt: 'asc' } } } });
  if (!approval) return issue(res, 404, 'Remediation not found.');
  res.json({ approval });
}));
for (const [path, decision] of [['approve', 'APPROVED'], ['reject', 'REJECTED'], ['cancel', 'CANCELLED']]) {
  router.post(`/remediations/:id/${path}`, operator, simulationOnly, route(async (req, res) => {
    if (!await decideApproval(req.params.id, req.user.id, decision)) return issue(res, 409, 'Remediation is not pending.');
    res.status(204).end();
  }));
}
router.post('/remediations/:id/execute', operator, simulationOnly, route(async (req, res) => {
  if (!await requestExecution(req.params.id, req.user.id)) return issue(res, 409, 'Approved remediation is unavailable for this simulation.');
  res.status(202).json({ queued: true });
}));
router.get('/services', route(async (_req, res) => res.json(await simulateOverview())));
router.get('/deployments', route(async (_req, res) => res.json({
  deployments: await prisma.deployment.findMany({ take: 50, orderBy: { deployedAt: 'desc' }, include: { service: { select: { displayName: true } } } }),
})));
router.get('/detection-rules', route(async (_req, res) => res.json({
  rules: await prisma.detectionRule.findMany({ orderBy: { name: 'asc' } }),
})));
router.patch('/detection-rules/:id', admin, route(async (req, res) => {
  const input = ruleSchema.safeParse(req.body);
  if (!input.success || !Object.keys(input.data).length) return issue(res, 400, 'Invalid detection rule changes.');
  const changed = await prisma.detectionRule.updateMany({ where: { id: req.params.id }, data: input.data });
  if (!changed.count) return issue(res, 404, 'Rule not found.');
  res.status(204).end();
}));

export default router;
