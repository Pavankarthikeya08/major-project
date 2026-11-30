import './config/env.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { startRealtime } from './config/realtime.js';
import { metrics, recordDuration } from './config/metrics.js';
import accountRoutes from './routes/accounts.js';
import { openapi } from './routes/openapi.js';
import operationsRoutes from './routes/operations.js';
import authRoutes from './routes/auth.js';
import incidentRoutes from './routes/incidents.js';
import { startDetectionLoop } from './incidents/simulation.js';
import { prisma } from './config/prisma.js';

const app = express();
const port = Number(process.env.PORT || 4000);
const origin = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin }));
app.use(express.json({ limit: '64kb' }));
app.use(recordDuration);
app.use('/api', rateLimit({ windowMs: 60_000, limit: 240, standardHeaders: true, legacyHeaders: false }));
app.get('/metrics', metrics);
app.use('/api/auth/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false }));

app.get('/api/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', database: 'connected', mode: process.env.SIMULATION_MODE === 'true' ? 'simulation' : 'live' });
  } catch {
    res.status(503).json({ status: 'degraded', database: 'unavailable' });
  }
});
app.use('/api/auth', authRoutes);
app.use('/api', incidentRoutes);
app.get('/api/openapi.json', (_req, res) => res.json(openapi));
app.use('/api', accountRoutes);
app.use('/api', operationsRoutes);
app.use((req, res) => res.status(404).json({ error: `Route not found: ${req.method} ${req.path}` }));
app.use((error, _req, res, _next) => {
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large.' });
  console.error(JSON.stringify({ level: 'error', message: error.message, time: new Date().toISOString() }));
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

const server = app.listen(port, () => console.log(`RootX API listening on http://localhost:${port}`));
const stopDetection = startDetectionLoop();
const stopRealtime = startRealtime(server, origin);
async function shutdown() {
  stopDetection();
  await stopRealtime();
  await prisma.$disconnect();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
