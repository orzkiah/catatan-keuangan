import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../db.ts';
import { notFound } from '../../lib/errors.ts';
import { checkReminders, prefsOf, upcomingSchedule } from '../../services/reminders.ts';

const PrefsBody = z.object({
  budget: z.boolean(),
  bills: z.boolean(),
  installments: z.boolean(),
  goals: z.boolean(),
  dailyReminder: z.boolean(),
  monthlySummary: z.boolean().default(true),
  dailyReminderTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Jam harus format HH:mm.'),
});

export async function notificationRoutes(app: FastifyInstance) {
  app.get('/notifications', async (req) => {
    const q = z.object({ unread: z.enum(['true', 'false']).optional(), limit: z.coerce.number().int().min(1).max(100).default(50) }).parse(req.query);
    // Pengingat diperiksa juga saat daftar dibuka, agar tidak menunggu putaran penjadwal berikutnya.
    await checkReminders(req.userId).catch((e) => req.log.error(e, 'Gagal membuat pengingat'));
    const where = { userId: req.userId, dismissedAt: null, ...(q.unread === 'true' ? { readAt: null } : {}) };
    const [items, unreadCount] = await Promise.all([
      prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, take: q.limit }),
      prisma.notification.count({ where: { userId: req.userId, dismissedAt: null, readAt: null } }),
    ]);
    return {
      unreadCount,
      items: items.map((n) => ({ id: n.id, type: n.type, title: n.title, body: n.body, link: n.link, read: !!n.readAt, createdAt: n.createdAt.toISOString() })),
    };
  });

  // Jadwal notifikasi lokal untuk HP (lihat upcomingSchedule).
  app.get('/notifications/schedule', async (req) => ({ items: await upcomingSchedule(req.userId) }));

  app.get('/notifications/prefs', async (req) => {
    const u = await prisma.user.findUniqueOrThrow({ where: { id: req.userId }, select: { notificationPrefs: true } });
    return { prefs: prefsOf(u.notificationPrefs) };
  });

  app.put('/notifications/prefs', async (req) => {
    const prefs = PrefsBody.parse(req.body);
    await prisma.user.update({ where: { id: req.userId }, data: { notificationPrefs: prefs } });
    return { prefs };
  });

  app.post('/notifications/:id/read', async (req, reply) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const { count } = await prisma.notification.updateMany({ where: { id, userId: req.userId, readAt: null }, data: { readAt: new Date() } });
    if (!count && !(await prisma.notification.count({ where: { id, userId: req.userId } }))) throw notFound('Notifikasi tidak ditemukan.');
    return reply.status(204).send();
  });

  app.post('/notifications/read-all', async (req, reply) => {
    await prisma.notification.updateMany({ where: { userId: req.userId, readAt: null }, data: { readAt: new Date() } });
    return reply.status(204).send();
  });

  app.delete('/notifications/:id', async (req, reply) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    // Ditandai, bukan dihapus: pengingat yang sama (dedupeKey) akan dibuat lagi bila barisnya hilang.
    const { count } = await prisma.notification.updateMany({ where: { id, userId: req.userId, dismissedAt: null }, data: { dismissedAt: new Date() } });
    if (!count) throw notFound('Notifikasi tidak ditemukan.');
    return reply.status(204).send();
  });
}
