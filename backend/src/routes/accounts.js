import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { authenticate, requireRoles } from '../middleware/auth.js';

const router = Router();
const fields = { id: true, name: true, email: true, role: true, active: true };
const role = z.enum(['ADMIN', 'ENGINEER', 'VIEWER']);
const account = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).refine((value) => Buffer.byteLength(value) <= 72),
  role,
});
const change = z.object({ role: role.optional(), active: z.boolean().optional() })
  .refine((data) => data.role !== undefined || data.active !== undefined);

router.use('/accounts', authenticate, requireRoles('ADMIN'));
router.get('/accounts', async (_req, res, next) => {
  try { res.json({ accounts: await prisma.user.findMany({ orderBy: { email: 'asc' }, select: fields, take: 100 }) }); }
  catch (error) { next(error); }
});
router.post('/accounts', async (req, res, next) => {
  const input = account.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Enter valid account details and a password of at least 12 characters.' });
  try {
    const { password, ...data } = input.data;
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({ data: { ...data, email: data.email.toLowerCase(), passwordHash }, select: fields });
    res.status(201).json({ account: user });
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json({ error: 'Email is already registered.' });
    next(error);
  }
});
router.patch('/accounts/:id', async (req, res, next) => {
  const input = change.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Invalid account changes.' });
  if (req.params.id === req.user.id) return res.status(409).json({ error: 'Another admin must change your access.' });
  try {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: req.params.id }, data: input.data });
      await tx.auditLog.create({ data: {
        userId: req.user.id, action: 'ACCOUNT_UPDATED', entityType: 'account', entityId: req.params.id, metadata: input.data,
      } });
    });
    res.status(204).end();
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Account not found.' });
    next(error);
  }
});

export default router;
