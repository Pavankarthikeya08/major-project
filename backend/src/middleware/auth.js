import jwt from 'jsonwebtoken';
import { prisma } from '../config/prisma.js';

const secret = () => {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters.');
  }
  return process.env.JWT_SECRET;
};

export async function sessionUser(token) {
  const payload = jwt.verify(token, secret(), { algorithms: ['HS256'] });
  return prisma.user.findFirst({ where: { id: payload.sub, active: true },
    select: { id: true, email: true, name: true, role: true } });
}

export async function authenticate(req, res, next) {
  try {
    const token = req.get('authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) return res.status(401).json({ error: 'Authentication required.' });
    const user = await sessionUser(token);
    if (!user) return res.status(401).json({ error: 'Account unavailable.' });
    req.user = { id: user.id, email: user.email, name: user.name, role: user.role };
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Invalid or expired session.' });
    }
    next(error);
  }
}

export function requireRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to perform this action.' });
    }
    next();
  };
}

export function createSession(user) {
  return jwt.sign({ sub: user.id, role: user.role }, secret(), {
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  });
}
