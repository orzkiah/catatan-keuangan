import jwt from '@fastify/jwt';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { prisma } from '../db.ts';
import { env } from '../env.ts';
import { unauthorized } from '../lib/errors.ts';

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string; sid?: string };
    user: { sub: string; sid?: string };
  }
}

declare module 'fastify' {
  interface FastifyRequest {
    /** ID pengguna dari access token. Semua query data wajib memakai ini. */
    userId: string;
    /** Sesi (perangkat) asal access token; kosong untuk token lama tanpa sid. */
    sessionId: string;
  }
  interface FastifyInstance {
    authenticate: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export const ACCESS_TOKEN_TTL = '15m';

export async function registerAuth(app: FastifyInstance) {
  await app.register(jwt, { secret: env.JWT_SECRET, sign: { expiresIn: ACCESS_TOKEN_TTL } });
  app.decorateRequest('userId', '');
  app.decorateRequest('sessionId', '');

  app.decorate('authenticate', async (req: FastifyRequest) => {
    try {
      await req.jwtVerify();
    } catch {
      throw unauthorized('Sesi Anda telah berakhir. Silakan masuk kembali.');
    }
    const { sub: userId, sid } = req.user;
    if (sid) {
      // Sesi yang dicabut (keluar dari perangkat itu) langsung tidak berlaku, tanpa menunggu token kedaluwarsa.
      const live = await prisma.session.count({ where: { id: sid, userId, revokedAt: null, expiresAt: { gt: new Date() } } });
      if (!live) throw unauthorized('Sesi Anda telah berakhir. Silakan masuk kembali.');
    } else {
      // Pastikan pengguna masih ada (mis. belum dihapus).
      const exists = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
      if (!exists) throw unauthorized();
    }
    req.userId = userId;
    req.sessionId = sid ?? '';
  });
}
