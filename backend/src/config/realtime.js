import { Server } from 'socket.io';
import { prisma } from './prisma.js';
import { sessionUser } from '../middleware/auth.js';

export function startRealtime(server, origin) {
  const io = new Server(server, {
    cors: { origin },
    allowRequest: (req, done) => done(null, !req.headers.origin || req.headers.origin === origin),
  });
  io.use(async (socket, next) => {
    try {
      if (await sessionUser(socket.handshake.auth.token)) return next();
    } catch { /* Reject invalid sessions. */ }
    next(new Error('Authentication required.'));
  });
  let previous;
  let checking = false;
  const timer = setInterval(async () => {
    if (checking || !io.engine.clientsCount) return;
    checking = true;
    try {
      const [simulation, incidents, events, runs] = await Promise.all([
        prisma.systemConfig.aggregate({ _max: { updatedAt: true } }),
        prisma.incident.aggregate({ _max: { updatedAt: true } }),
        prisma.incidentEvent.aggregate({ _max: { createdAt: true } }),
        prisma.investigation.findFirst({ orderBy: { startedAt: { sort: 'desc', nulls: 'last' } }, select: { startedAt: true, status: true } }),
      ]);
      const revision = JSON.stringify([simulation, incidents, events, runs]);
      if (previous !== revision) io.emit('rootx:change');
      previous = revision;
    } catch (error) {
      console.error(JSON.stringify({ component: 'realtime', message: error.message }));
    } finally { checking = false; }
  }, 1500);
  return async () => { clearInterval(timer); await io.close(); };
}
