import dotenv from 'dotenv';
dotenv.config({ path: new URL('../../.env', import.meta.url) });
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import authRoutes from './routes/auth.js';
import incidentRoutes from './routes/incidents.js';
import { startDetectionLoop } from './incidents/simulation.js';
import { prisma } from './config/prisma.js';

const app = express();
const port = Number(process.env.PORT || 4000);
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '1mb' }));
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
app.use((req, res) => res.status(404).json({ error: `Route not found: ${req.method} ${req.path}` }));
app.use((error, _req, res, _next) => {
  console.error(JSON.stringify({ level: 'error', message: error.message, time: new Date().toISOString() }));
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

const server = app.listen(port, () => console.log(`RootX API listening on http://localhost:${port}`));
const stopDetection = startDetectionLoop();
async function shutdown() {
  stopDetection();
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
