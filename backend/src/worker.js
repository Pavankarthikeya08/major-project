import './config/env.js';
import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import { prisma } from './config/prisma.js';
import { investigate, failInvestigation } from './investigation/run.js';
import { executeRecovery, failRecovery } from './remediation/workflow.js';

const url = process.env.REDIS_URL || 'redis://localhost:6379';
const producer = new Redis(url, { maxRetriesPerRequest: 1, enableOfflineQueue: false });
const consumer = new Redis(url, { maxRetriesPerRequest: null });
const queue = new Queue('rootx-work', { connection: producer });
const handlers = { investigate, recover: executeRecovery };
const fail = { investigate: failInvestigation, recover: failRecovery };
const report = (error) => console.error(JSON.stringify({ component: 'worker', message: error.message }));
producer.on('error', report);
consumer.on('error', report);
queue.on('error', report);

const worker = new Worker('rootx-work', (job) => handlers[job.name](job.data.id), {
  connection: consumer, concurrency: 2, lockDuration: 60_000,
});
worker.on('error', report);
worker.on('failed', (job, error) => {
  report(error);
  if (job && job.attemptsMade >= job.opts.attempts) fail[job.name](job.data.id).catch(report);
});

async function enqueue(name, rows) {
  for (const { id } of rows) {
    const jobId = `${name}-${id}`;
    const existing = await queue.getJob(jobId);
    if (existing) {
      if (await existing.isFailed()) await fail[name](id);
      continue;
    }
    await queue.add(name, { id }, {
      jobId, attempts: 3, backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: true, removeOnFail: { age: 86400 },
    });
  }
}

let scanning = false;
const timer = setInterval(async () => {
  if (scanning || producer.status !== 'ready') return;
  scanning = true;
  try {
    const [runs, approvals] = await Promise.all([
      prisma.investigation.findMany({ where: { status: { in: ['QUEUED', 'RUNNING'] } }, select: { id: true }, take: 50, orderBy: { createdAt: 'asc' } }),
      prisma.remediationApproval.findMany({ where: { status: 'APPROVED', incident: { status: 'REMEDIATING' } }, select: { id: true }, take: 50 }),
    ]);
    await enqueue('investigate', runs);
    await enqueue('recover', approvals);
  } catch (error) { report(error); }
  finally { scanning = false; }
}, 1000);

async function shutdown() {
  clearInterval(timer);
  await worker.close();
  await queue.close();
  producer.disconnect();
  consumer.disconnect();
  await prisma.$disconnect();
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
