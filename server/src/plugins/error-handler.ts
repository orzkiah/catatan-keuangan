import type { FastifyError, FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { AppError } from '../lib/errors.ts';

type PrismaLikeError = { code?: string; meta?: { target?: unknown } };

/** Bentuk error seragam: { error: { code, message, details? } } */
export function registerErrorHandler(app: FastifyInstance) {
  app.setErrorHandler((err: FastifyError | Error, req, reply) => {
    if (err instanceof ZodError) {
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: err.issues[0]?.message ?? 'Data tidak valid.',
          details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        },
      });
    }
    if (err instanceof AppError) {
      return reply
        .status(err.statusCode)
        .send({ error: { code: err.code, message: err.message, details: err.details } });
    }
    const pe = err as PrismaLikeError;
    if (pe.code === 'P2002') {
      // Semua batasan unik untuk nama berakhiran _name_key (accounts_user_id_name_key, dst.).
      const message = err.message.includes('_name_key') ? 'Nama ini sudah dipakai. Gunakan nama lain.' : 'Data yang sama sudah tersimpan.';
      return reply.status(409).send({ error: { code: 'CONFLICT', message } });
    }
    if (pe.code === 'P2003') {
      return reply
        .status(409)
        .send({ error: { code: 'IN_USE', message: 'Data ini masih dipakai oleh data lain sehingga tidak dapat dihapus.' } });
    }
    if (pe.code === 'P2025') {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Data tidak ditemukan.' } });
    }
    const fe = err as FastifyError;
    if (fe.statusCode === 429) {
      return reply
        .status(429)
        .send({ error: { code: 'TOO_MANY_REQUESTS', message: 'Terlalu banyak percobaan. Coba lagi dalam 1 menit.' } });
    }
    if (fe.statusCode && fe.statusCode < 500) {
      return reply.status(fe.statusCode).send({ error: { code: fe.code ?? 'BAD_REQUEST', message: fe.message } });
    }
    req.log.error(err);
    return reply
      .status(500)
      .send({ error: { code: 'INTERNAL_ERROR', message: 'Terjadi kesalahan di server. Silakan coba lagi.' } });
  });

  app.setNotFoundHandler((req, reply) => {
    reply.status(404).send({ error: { code: 'NOT_FOUND', message: `Rute ${req.method} ${req.url} tidak ada.` } });
  });
}
