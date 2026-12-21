import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../db.ts';
import { env } from '../../env.ts';
import { conflict } from '../../lib/errors.ts';
import * as auth from './service.ts';

const email = z.string().trim().min(1, 'Email wajib diisi.').max(255).email('Format email tidak valid.');
export const passwordRule = z
  .string()
  .min(8, 'Password minimal 8 karakter.')
  .max(128, 'Password maksimal 128 karakter.')
  .regex(/[A-Za-z]/, 'Password harus mengandung huruf.')
  .regex(/[0-9]/, 'Password harus mengandung angka.');

const RegisterBody = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter.').max(100),
  email,
  password: passwordRule,
});
const LoginBody = z.object({ email, password: z.string().min(1, 'Password wajib diisi.') });
const RefreshBody = z.object({ refreshToken: z.string().min(10) });
const ForgotBody = z.object({ email });
const ResetBody = z.object({ token: z.string().min(10, 'Kode reset tidak valid.'), password: passwordRule });
const ChangePasswordBody = z.object({ currentPassword: z.string().min(1, 'Password saat ini wajib diisi.'), newPassword: passwordRule });
const UpdateMeBody = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  email: email.optional(),
  currency: z.string().length(3).toUpperCase().optional(),
  dateFormat: z.enum(['DD/MM/YYYY', 'DD-MM-YYYY', 'YYYY-MM-DD']).optional(),
  paydayDay: z.number().int().min(1, 'Tanggal gajian 1–28.').max(28, 'Tanggal gajian 1–28.').optional(),
  theme: z.enum(['SYSTEM', 'LIGHT', 'DARK']).optional(),
  notificationPrefs: z
    .object({
      budget: z.boolean(),
      bills: z.boolean(),
      installments: z.boolean(),
      goals: z.boolean(),
      dailyReminder: z.boolean(),
      dailyReminderTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    })
    .optional(),
});

// Batas percobaan ketat untuk endpoint yang rawan brute force.
const strict = { config: { rateLimit: { max: env.NODE_ENV === 'test' ? 10_000 : 10, timeWindow: '1 minute' } } };

export async function authRoutes(app: FastifyInstance) {
  app.post('/auth/register', strict, async (req, reply) => {
    const body = RegisterBody.parse(req.body);
    const result = await auth.register(app, body, req.headers['user-agent']);
    return reply.status(201).send(result);
  });

  app.post('/auth/login', strict, async (req) => {
    return auth.login(app, LoginBody.parse(req.body), req.headers['user-agent']);
  });

  app.post('/auth/refresh', async (req) => {
    return auth.refresh(app, RefreshBody.parse(req.body).refreshToken, req.headers['user-agent']);
  });

  app.post('/auth/logout', async (req, reply) => {
    await auth.logout(RefreshBody.parse(req.body).refreshToken);
    return reply.status(204).send();
  });

  app.post('/auth/forgot-password', strict, async (req) => {
    await auth.forgotPassword(ForgotBody.parse(req.body).email, req.log);
    return { message: 'Jika email terdaftar, tautan reset password telah dikirim.' };
  });

  app.post('/auth/reset-password', strict, async (req) => {
    const { token, password } = ResetBody.parse(req.body);
    await auth.resetPassword(token, password);
    return { message: 'Password berhasil diperbarui. Silakan masuk dengan password baru.' };
  });

  // ---- Rute yang butuh login ----
  app.register(async (priv) => {
    priv.addHook('preHandler', app.authenticate);

    priv.get('/me', async (req) => {
      const user = await prisma.user.findUniqueOrThrow({ where: { id: req.userId } });
      return { user: auth.publicUser(user) };
    });

    priv.patch('/me', async (req) => {
      const body = UpdateMeBody.parse(req.body);
      if (body.email) {
        const lower = body.email.toLowerCase();
        const taken = await prisma.user.findFirst({ where: { email: lower, NOT: { id: req.userId } }, select: { id: true } });
        if (taken) throw conflict('Email sudah dipakai akun lain.');
        body.email = lower;
      }
      const user = await prisma.user.update({ where: { id: req.userId }, data: body });
      return { user: auth.publicUser(user) };
    });

    priv.post('/me/password', strict, async (req) => {
      const { currentPassword, newPassword } = ChangePasswordBody.parse(req.body);
      await auth.changePassword(req.userId, currentPassword, newPassword, req.sessionId || undefined);
      return { message: 'Password berhasil diubah. Perangkat lain telah dikeluarkan.' };
    });

    priv.post('/auth/logout-all', async (req, reply) => {
      await auth.logoutAll(req.userId);
      return reply.status(204).send();
    });
  });
}
