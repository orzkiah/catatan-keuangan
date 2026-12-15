import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyServerOptions } from 'fastify';
import { checkDatabase } from './db.ts';
import { corsOrigins, env } from './env.ts';
import { accountRoutes } from './modules/accounts/routes.ts';
import { attachmentRoutes, fileRoutes } from './modules/attachments/routes.ts';
import { authRoutes } from './modules/auth/routes.ts';
import { calendarRoutes } from './modules/calendar/routes.ts';
import { budgetRoutes } from './modules/budgets/routes.ts';
import { categoryRoutes } from './modules/categories/routes.ts';
import { debtRoutes } from './modules/debts/routes.ts';
import { dashboardRoutes } from './modules/dashboard/routes.ts';
import { ioRoutes } from './modules/io/routes.ts';
import { noteRoutes } from './modules/notes/routes.ts';
import { notificationRoutes } from './modules/notifications/routes.ts';
import { recurringRoutes } from './modules/recurring/routes.ts';
import { reportRoutes } from './modules/reports/routes.ts';
import { settingsRoutes } from './modules/settings/routes.ts';
import { savingsRoutes } from './modules/savings/routes.ts';
import { transactionRoutes } from './modules/transactions/routes.ts';
import { registerAuth } from './plugins/auth.ts';
import { registerErrorHandler } from './plugins/error-handler.ts';

export async function buildApp(opts: FastifyServerOptions = {}) {
  const app = Fastify({
    logger: env.NODE_ENV === 'test' ? false : { level: 'info' },
    bodyLimit: 1024 * 1024,
    // Di hosting (Render) server berada di balik proxy: pakai IP asli pengguna untuk rate limit.
    trustProxy: env.NODE_ENV === 'production',
    ...opts,
  });

  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(cors, {
    // Aplikasi Android/iOS tidak mengirim header Origin; browser hanya diizinkan dari daftar.
    origin: (origin, cb) => cb(null, !origin || corsOrigins.includes(origin)),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    credentials: false,
  });
  await app.register(rateLimit, {
    global: true,
    max: env.NODE_ENV === 'test' ? 10_000 : 300,
    timeWindow: '1 minute',
  });
  await registerAuth(app);
  registerErrorHandler(app);

  // Untuk penjaga server agar Render gratis tidak tidur: tanpa database, jadi Neon tetap boleh tidur.
  app.get('/ping', async () => 'ok');

  app.get('/health', async (_req, reply) => {
    const db = await checkDatabase();
    return reply.status(db ? 200 : 503).send({ status: db ? 'ok' : 'degraded', db: db ? 'up' : 'down' });
  });

  await app.register(authRoutes);
  await app.register(fileRoutes);
  // Semua modul data keuangan wajib login.
  await app.register(async (priv) => {
    priv.addHook('preHandler', app.authenticate);
    await priv.register(accountRoutes);
    await priv.register(categoryRoutes);
    await priv.register(transactionRoutes);
    await priv.register(dashboardRoutes);
    await priv.register(budgetRoutes);
    await priv.register(notificationRoutes);
    await priv.register(savingsRoutes);
    await priv.register(debtRoutes);
    await priv.register(reportRoutes);
    await priv.register(ioRoutes);
    await priv.register(attachmentRoutes);
    await priv.register(recurringRoutes);
    await priv.register(calendarRoutes);
    await priv.register(noteRoutes);
    await priv.register(settingsRoutes);
  });

  return app;
}
