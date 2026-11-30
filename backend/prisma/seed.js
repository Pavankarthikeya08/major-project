import dotenv from 'dotenv';
dotenv.config({ path: new URL('../../.env', import.meta.url) });
import { scenarioRules } from '../src/incidents/scenarios.js';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const email = (process.env.SEED_ADMIN_EMAIL || 'admin@rootx.local').toLowerCase();
const password = process.env.SEED_ADMIN_PASSWORD;
if (!password || password.length < 12) {
  throw new Error('Set SEED_ADMIN_PASSWORD to a unique password of at least 12 characters before seeding.');
}

try {
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.user.upsert({
    where: { email },
    update: { passwordHash, active: true, role: 'ADMIN' },
    create: { email, name: 'RootX Admin', passwordHash, role: 'ADMIN' },
  });
  const services = [
    { name: 'api-gateway', displayName: 'API Gateway', description: 'Public API entry point' },
    { name: 'orders-api', displayName: 'Orders API', description: 'Order processing service' },
    { name: 'postgres-primary', displayName: 'PostgreSQL', description: 'Primary application database' },
    { name: 'redis-cache', displayName: 'Redis', description: 'Application cache' },
  ];
  for (const service of services) await prisma.service.upsert({ where: { name: service.name }, update: service, create: service });
  for (const rule of scenarioRules) {
    await prisma.detectionRule.upsert({ where: { id: rule.id }, update: {}, create: rule });
  }
  console.log(`Seeded admin account ${email} and ${services.length} services.`);
} finally {
  await prisma.$disconnect();
}
