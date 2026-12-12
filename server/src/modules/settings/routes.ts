// Pengaturan: sesi perangkat, backup/restore, export seluruh data, hapus akun.
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { formatDMY, todayJakarta } from '../../../../shared/dates.ts';
import { env } from '../../env.ts';
import { prisma } from '../../db.ts';
import { verifyPassword } from '../../lib/crypto.ts';
import { badRequest, notFound } from '../../lib/errors.ts';
import { isoDate, isoDateOrNull } from '../../lib/serialize.ts';
import { buildWorkbook } from '../../lib/xlsx.ts';
import { accountBalances } from '../../services/ledger.ts';
import { removeFiles } from '../attachments/routes.ts';
import { sendFile, TX_EXPORT_COLUMNS, txRow } from '../reports/routes.ts';
import { serializeTx, txInclude } from '../transactions/service.ts';
import { createDefaults } from '../auth/service.ts';
import { BackupFile, buildBackup, restoreBackup, wipe } from './backup.ts';

/** "Chrome · Windows" dari user-agent; cukup untuk mengenali perangkat, tanpa pustaka tambahan. */
export function deviceLabel(ua: string | null) {
  if (!ua) return 'Perangkat tidak dikenal';
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iOS/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows' : /Mac OS X|Macintosh/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : null;
  const app = /okhttp|Expo|CFNetwork|Dalvik/i.test(ua)
    ? 'Aplikasi Rupialog'
    : /Edg\//.test(ua)
      ? 'Edge'
      : /OPR\//.test(ua)
        ? 'Opera'
        : /Firefox\//.test(ua)
          ? 'Firefox'
          : /Chrome\//.test(ua)
            ? 'Chrome'
            : /Safari\//.test(ua)
              ? 'Safari'
              : null;
  return [app, os].filter(Boolean).join(' · ') || ua.slice(0, 60);
}

const Password = z.object({ password: z.string().min(1, 'Masukkan password Anda.') });

async function checkPassword(userId: string, password: string) {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true } });
  if (!(await verifyPassword(password, u.passwordHash))) throw badRequest('Password salah.', { password: 'Password salah.' });
}

const ACCOUNT_TYPE: Record<string, string> = { CASH: 'Tunai', BANK: 'Bank', EWALLET: 'Dompet digital', DIGITAL_WALLET: 'Dompet digital', CREDIT_CARD: 'Kartu kredit', SAVINGS: 'Tabungan' };

export async function settingsRoutes(app: FastifyInstance) {
  // ---- Sesi / perangkat ----
  app.get('/me/sessions', async (req) => {
    const rows = await prisma.session.findMany({
      where: { userId: req.userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    return {
      items: rows.map((s) => ({ id: s.id, device: deviceLabel(s.userAgent), lastActiveAt: s.createdAt.toISOString(), expiresAt: s.expiresAt.toISOString(), current: s.id === req.sessionId })),
    };
  });

  app.delete('/me/sessions/:id', async (req, reply) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    // Dihapus (bukan ditandai dicabut) agar perangkat itu cukup diminta masuk lagi, tidak dianggap pencurian token.
    const { count } = await prisma.session.deleteMany({ where: { id, userId: req.userId, revokedAt: null } });
    if (!count) throw notFound('Sesi tidak ditemukan.');
    return reply.status(204).send();
  });

  // ---- Backup & restore ----
  app.get('/me/backup', async (req, reply) => {
    const backup = await buildBackup(req.userId);
    return sendFile(reply, JSON.stringify(backup), `rupialog-backup-${todayJakarta()}.json`, 'application/json; charset=utf-8');
  });

  app.post('/me/restore', { bodyLimit: 30 * 1024 * 1024, config: { rateLimit: { max: env.NODE_ENV === 'test' ? 10_000 : 5, timeWindow: '1 minute' } } }, async (req) => {
    const body = z.object({ password: z.string().min(1, 'Masukkan password Anda.'), backup: z.unknown() }).parse(req.body);
    await checkPassword(req.userId, body.password);
    const parsed = BackupFile.safeParse(body.backup);
    if (!parsed.success) throw badRequest(parsed.error.issues[0]?.message.startsWith('Berkas') || parsed.error.issues[0]?.message.startsWith('Versi') ? parsed.error.issues[0].message : 'Berkas backup tidak valid atau rusak.');
    const restored = await restoreBackup(req.userId, parsed.data);
    return { restored };
  });

  // ---- Export seluruh data (Excel, satu sheet per modul) ----
  app.get('/me/export', async (req, reply) => {
    const userId = req.userId;
    const today = todayJakarta();
    const [accounts, balances, categories, txs, budgets, goals, debts, recurring, notes] = await Promise.all([
      prisma.account.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
      accountBalances(userId, today),
      prisma.category.findMany({ where: { userId }, include: { subcategories: true }, orderBy: [{ type: 'asc' }, { sortOrder: 'asc' }] }),
      prisma.transaction.findMany({ where: { userId }, include: txInclude, orderBy: [{ date: 'asc' }, { time: 'asc' }] }),
      prisma.budget.findMany({ where: { userId }, include: { categories: { include: { category: true } } }, orderBy: { month: 'asc' } }),
      prisma.savingsGoal.findMany({ where: { userId }, include: { savingsAccount: true } }),
      prisma.debt.findMany({ where: { userId }, include: { payments: true } }),
      prisma.recurringTransaction.findMany({ where: { userId }, include: { account: true, category: true } }),
      prisma.note.findMany({ where: { userId }, include: { tags: { include: { tag: true } } }, orderBy: { noteDate: 'asc' } }),
    ]);
    const money = (b: bigint | null) => (b === null ? null : Number(b));
    const buf = await buildWorkbook([
      {
        name: 'Akun',
        title: `Akun & saldo per ${formatDMY(today)}`,
        columns: [
          { header: 'Nama', key: 'name', width: 24 },
          { header: 'Jenis', key: 'type', width: 16 },
          { header: 'Saldo awal', key: 'initial', width: 16, money: true },
          { header: 'Saldo saat ini', key: 'balance', width: 16, money: true },
          { header: 'Diarsipkan', key: 'archived', width: 12 },
        ],
        rows: accounts.map((a) => ({ name: a.name, type: ACCOUNT_TYPE[a.type] ?? a.type, initial: money(a.initialBalance), balance: balances.get(a.id) ?? 0, archived: a.isArchived ? 'Ya' : '' })),
      },
      {
        name: 'Kategori',
        columns: [
          { header: 'Jenis', key: 'type', width: 14 },
          { header: 'Kategori', key: 'name', width: 26 },
          { header: 'Subkategori', key: 'subs', width: 60 },
        ],
        rows: categories.map((c) => ({ type: c.type === 'INCOME' ? 'Pemasukan' : 'Pengeluaran', name: c.name, subs: c.subcategories.map((s) => s.name).join(', ') })),
      },
      { name: 'Transaksi', columns: TX_EXPORT_COLUMNS, rows: txs.map((t) => txRow(serializeTx(t))) },
      {
        name: 'Anggaran',
        columns: [
          { header: 'Bulan', key: 'month', width: 10 },
          { header: 'Kategori', key: 'category', width: 26 },
          { header: 'Batas', key: 'limit', width: 16, money: true },
        ],
        rows: budgets.flatMap((b) => [
          { month: isoDate(b.month).slice(0, 7), category: 'Total bulanan', limit: money(b.totalLimit) },
          ...b.categories.map((c) => ({ month: isoDate(b.month).slice(0, 7), category: c.category.name, limit: money(c.limit) })),
        ]),
      },
      {
        name: 'Tabungan',
        columns: [
          { header: 'Target', key: 'name', width: 26 },
          { header: 'Nominal target', key: 'target', width: 16, money: true },
          { header: 'Tenggat', key: 'deadline', width: 12 },
          { header: 'Akun tabungan', key: 'account', width: 20 },
          { header: 'Status', key: 'status', width: 12 },
        ],
        rows: goals.map((g) => ({ name: g.name, target: money(g.targetAmount), deadline: g.deadline ? formatDMY(isoDate(g.deadline)) : '', account: g.savingsAccount.name, status: g.status })),
      },
      {
        name: 'Utang & Piutang',
        columns: [
          { header: 'Jenis', key: 'kind', width: 10 },
          { header: 'Pihak', key: 'who', width: 22 },
          { header: 'Pokok', key: 'principal', width: 16, money: true },
          { header: 'Sudah dibayar', key: 'paid', width: 16, money: true },
          { header: 'Mulai', key: 'start', width: 12 },
          { header: 'Jatuh tempo', key: 'due', width: 12 },
          { header: 'Status', key: 'status', width: 12 },
        ],
        rows: debts.map((d) => ({
          kind: d.kind === 'PAYABLE' ? 'Utang' : 'Piutang',
          who: d.counterparty,
          principal: money(d.principal),
          paid: d.payments.filter((p) => p.status === 'PAID').reduce((s, p) => s + Number(p.amount), 0),
          start: formatDMY(isoDate(d.startDate)),
          due: isoDateOrNull(d.dueDate) ? formatDMY(isoDate(d.dueDate!)) : '',
          status: d.status,
        })),
      },
      {
        name: 'Transaksi berulang',
        columns: [
          { header: 'Nama', key: 'name', width: 26 },
          { header: 'Jenis', key: 'type', width: 12 },
          { header: 'Nominal', key: 'amount', width: 16, money: true },
          { header: 'Frekuensi', key: 'freq', width: 14 },
          { header: 'Mulai', key: 'start', width: 12 },
          { header: 'Akun', key: 'account', width: 18 },
          { header: 'Kategori', key: 'category', width: 22 },
          { header: 'Aktif', key: 'active', width: 8 },
        ],
        rows: recurring.map((r) => ({
          name: r.name,
          type: r.type,
          amount: money(r.amount),
          freq: `${r.interval > 1 ? `${r.interval}× ` : ''}${{ DAILY: 'Harian', WEEKLY: 'Mingguan', MONTHLY: 'Bulanan', YEARLY: 'Tahunan' }[r.frequency]}`,
          start: formatDMY(isoDate(r.startDate)),
          account: r.account.name,
          category: r.category?.name ?? '',
          active: r.isActive ? 'Ya' : 'Tidak',
        })),
      },
      {
        name: 'Catatan',
        columns: [
          { header: 'Tanggal', key: 'date', width: 12 },
          { header: 'Judul', key: 'title', width: 30 },
          { header: 'Isi', key: 'content', width: 70 },
          { header: 'Tag', key: 'tags', width: 24 },
        ],
        rows: notes.map((n) => ({ date: formatDMY(isoDate(n.noteDate)), title: n.title, content: n.content, tags: n.tags.map((t) => t.tag.name).join(', ') })),
      },
    ]);
    return sendFile(reply, buf, `rupialog-semua-data-${today}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  });

  // ---- Reset data: hapus semua data keuangan, lalu kembali ke isi awal seperti akun baru ----
  // Profil, email, password, dan pengaturan tetap. Butuh konfirmasi password.
  app.post('/me/reset', { config: { rateLimit: { max: env.NODE_ENV === 'test' ? 10_000 : 5, timeWindow: '1 minute' } } }, async (req) => {
    const { password } = Password.parse(req.body ?? {});
    await checkPassword(req.userId, password);
    const keys = await prisma.$transaction(async (tx) => {
      const k = await wipe(tx, req.userId);
      await createDefaults(tx, req.userId);
      return k;
    }, { timeout: 60_000 });
    await removeFiles(keys);
    return { ok: true };
  });

  // ---- Hapus akun permanen ----
  app.delete('/me', { config: { rateLimit: { max: env.NODE_ENV === 'test' ? 10_000 : 5, timeWindow: '1 minute' } } }, async (req, reply) => {
    const { password } = Password.parse(req.body ?? {});
    await checkPassword(req.userId, password);
    const files = await prisma.attachment.findMany({ where: { userId: req.userId }, select: { storageKey: true } });
    // Transaksi dulu (relasi ke akun & kategori bersifat RESTRICT), lalu pengguna — sisanya ikut terhapus (CASCADE).
    await prisma.$transaction([prisma.transaction.deleteMany({ where: { userId: req.userId } }), prisma.recurringTransaction.deleteMany({ where: { userId: req.userId } }), prisma.savingsGoal.deleteMany({ where: { userId: req.userId } }), prisma.user.delete({ where: { id: req.userId } })]);
    await removeFiles(files.map((f) => f.storageKey));
    return reply.status(204).send();
  });
}
