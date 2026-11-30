import { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { getScenario } from '../incidents/scenarios.js';
import { simulationStatus, startSimulation, stopSimulation } from '../incidents/simulation.js';

const router = Router();
const operators = requireRoles('ADMIN', 'ENGINEER');
const route = (handler) => (req, res, next) => Promise.resolve(handler(req, res)).catch(next);
const onlySimulation = (_req, res, next) => {
  if (process.env.SIMULATION_MODE !== 'true') return res.status(403).json({ error: 'Simulation mode is disabled.' });
  next();
};

router.get('/incident-overview', authenticate, route(async (_req, res) => {
  const [incidents, activeCount, criticalCount, resolvedCount, resolution, simulation] = await Promise.all([
    prisma.incident.findMany({
      take: 25, orderBy: { openedAt: 'desc' },
      include: { service: { select: { displayName: true } } },
    }),
    prisma.incident.count({ where: { status: { notIn: ['RESOLVED', 'CLOSED'] } } }),
    prisma.incident.count({ where: { severity: 'CRITICAL', status: { notIn: ['RESOLVED', 'CLOSED'] } } }),
    prisma.incident.count({ where: { resolvedAt: { not: null } } }),
    prisma.$queryRaw`SELECT AVG(EXTRACT(EPOCH FROM ("resolvedAt" - "openedAt")))::float AS seconds FROM "Incident" WHERE "resolvedAt" IS NOT NULL`,
    simulationStatus(),
  ]);
  res.json({ incidents, activeCount, criticalCount, resolvedCount, averageResolutionSeconds: resolution[0].seconds, simulation });
}));
router.get('/incidents/:id', authenticate, route(async (req, res) => {
  const incident = await prisma.incident.findUnique({
    where: { id: req.params.id },
    include: {
      service: { select: { displayName: true } },
      events: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
      investigations: { orderBy: { createdAt: 'desc' } },
      evidence: { where: { investigationId: null }, orderBy: { observedAt: 'asc' } },
      rootCauses: { orderBy: { createdAt: 'desc' }, include: { evidenceLinks: true } },
      recommendations: { orderBy: { createdAt: 'desc' } },
      approvals: { orderBy: { createdAt: 'desc' }, include: { auditLogs: { orderBy: { createdAt: 'asc' } } } },
    },
  });
  if (!incident) return res.status(404).json({ error: 'Incident not found.' });
  res.json({ incident });
}));

router.get('/simulation/status', authenticate, route(async (_req, res) => res.json(await simulationStatus())));
router.get('/simulation/scenarios', authenticate, route(async (_req, res) => {
  res.json({ scenarios: (await simulationStatus()).availableScenarios });
}));

router.post('/simulation/trigger', authenticate, operators, onlySimulation, route(async (req, res) => {
  const scenario = getScenario(req.body?.scenario);
  if (!scenario) return res.status(400).json({ error: 'Unknown scenario.' });
  if (!await startSimulation(scenario)) return res.status(409).json({ error: 'A simulation is already running.' });
  res.status(202).json({ active: true });
}));
router.post('/simulation/reset', authenticate, operators, onlySimulation, route(async (_req, res) => {
  await stopSimulation();
  res.status(204).end();
}));

export default router;
