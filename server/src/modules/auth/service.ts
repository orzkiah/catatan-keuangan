import type { FastifyInstance } from 'fastify';
import { prisma } from '../../db.ts';
import { env } from '../../env.ts';
import { hashPassword, randomToken, sha256, verifyPassword } from '../../lib/crypto.ts';
import { badRequest, conflict, unauthorized } from '../../lib/errors.ts';
import { sendMail } from '../../lib/mailer.ts';
import type { Prisma } from '../../../generated/prisma/client.ts';
import { avatarUrl } from '../attachments/routes.ts';
import { DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_CATEGORIES } from '../categories/defaults.ts';

const REFRESH_TTL_DAYS = 30;
const RESET_TTL_MINUTES = 60;

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  currency: string;
  dateFormat: string;
  paydayDay: number;
  theme: 'SYSTEM' | 'LIGHT' | 'DARK';
  notificationPrefs: unknown;
  avatarUrl: string | null;
  createdAt: string;
};

export function publicUser(u: {
  id: string;
  name: string;
  email: string;
  currency: string;
  dateFormat: string;
  paydayDay: number;
  theme: 'SYSTEM' | 'LIGHT' | 'DARK';
  notificationPrefs: unknown;
  avatarUpdatedAt?: Date | null;
  createdAt: Date;
}): PublicUser {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    currency: u.currency,
    dateFormat: u.dateFormat,
    paydayDay: u.paydayDay,
    theme: u.theme,
    notificationPrefs: u.notificationPrefs,
    avatarUrl: avatarUrl(u.id, u.avatarUpdatedAt ?? null),
    createdAt: u.createdAt.toISOString(),
  };
}

export const DEFAULT_NOTIFICATION_PREFS = {
  budget: true,
  bills: true,
  installments: true,
  goals: true,
  dailyReminder: true,
  dailyReminderTime: '20:00',
};

/** Akun Tunai + kategori bawaan (dipakai saat daftar dan saat reset data). */
export async function createDefaults(tx: Prisma.TransactionClient, userId: string) {
  await tx.account.create({ data: { userId, name: 'Uang Tunai', type: 'CASH', icon: 'wallet', color: '#139A4B' } });
  let order = 0;
  const all = [
    ...DEFAULT_INCOME_CATEGORIES.map((c) => ({ ...c, type: 'INCOME' as const })),
    ...DEFAULT_EXPENSE_CATEGORIES.map((c) => ({ ...c, type: 'EXPENSE' as const })),
  ];
  for (const c of all) {
    await tx.category.create({
      data: {
        userId,
        type: c.type,
        name: c.name,
        icon: c.icon,
        color: c.color,
        sortOrder: order++,
        isSystem: true,
        subcategories: { create: (c.subcategories ?? []).map((name) => ({ name })) },
      },
    });
  }
}

async function issueTokens(app: FastifyInstance, userId: string, userAgent?: string) {
  const refreshToken = randomToken();
  const session = await prisma.session.create({
    data: {
      userId,
      tokenHash: sha256(refreshToken),
      userAgent: userAgent?.slice(0, 255),
      expiresAt: new Date(Date.now() + REFRESH_TTL_DAYS * 86_400_000),
    },
  });
  const accessToken = app.jwt.sign({ sub: userId, sid: session.id });
  return { accessToken, refreshToken };
}

export async function register(
  app: FastifyInstance,
  input: { name: string; email: string; password: string },
  userAgent?: string,
) {
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) throw conflict('Email sudah terdaftar. Silakan masuk atau gunakan email lain.');
  const passwordHash = await hashPassword(input.password);
  const user = await prisma.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: { name: input.name.trim(), email, passwordHash, notificationPrefs: DEFAULT_NOTIFICATION_PREFS },
    });
    await createDefaults(tx, u.id);
    return u;
  });
  const tokens = await issueTokens(app, user.id, userAgent);
  return { user: publicUser(user), ...tokens };
}

export async function login(app: FastifyInstance, input: { email: string; password: string }, userAgent?: string) {
  const email = input.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  // Pesan sama untuk email tidak ada & password salah, agar email terdaftar tidak bisa ditebak.
  const ok = user ? await verifyPassword(input.password, user.passwordHash) : false;
  if (!user || !ok) throw unauthorized('Email atau password salah.');
  const tokens = await issueTokens(app, user.id, userAgent);
  return { user: publicUser(user), ...tokens };
}

/** Rotasi refresh token. Token lama yang dipakai ulang = tanda pencurian → semua sesi dicabut. */
const REUSE_GRACE_MS = 60_000;
/** Pencabutan paksa (keluar semua perangkat, reset password, token dicuri) juga mengakhiri masa berlaku,
 *  sehingga masa tenggang di bawah hanya berlaku untuk token yang diganti lewat rotasi biasa. */
const FORCED_REVOKE = () => ({ revokedAt: new Date(), expiresAt: new Date() });

export async function refresh(app: FastifyInstance, refreshToken: string, userAgent?: string) {
  const session = await prisma.session.findUnique({ where: { tokenHash: sha256(refreshToken) } });
  if (!session) throw unauthorized('Sesi tidak valid. Silakan masuk kembali.');
  // Masa tenggang: token yang baru saja diganti boleh dipakai sekali lagi dalam 60 detik. Di HP dengan sinyal
  // jelek, respons refresh bisa hilang di jalan sehingga aplikasi mengirim token lama lagi — itu bukan pencurian.
  if (session.revokedAt && Date.now() - session.revokedAt.getTime() < REUSE_GRACE_MS && session.expiresAt >= new Date()) {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: session.userId } });
    return { user: publicUser(user), ...(await issueTokens(app, user.id, userAgent)) };
  }
  if (session.revokedAt) {
    await prisma.session.updateMany({ where: { userId: session.userId, revokedAt: null }, data: FORCED_REVOKE() });
    throw unauthorized('Sesi tidak valid. Silakan masuk kembali.');
  }
  if (session.expiresAt < new Date()) throw unauthorized('Sesi Anda telah berakhir. Silakan masuk kembali.');
  await prisma.session.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
  const user = await prisma.user.findUniqueOrThrow({ where: { id: session.userId } });
  const tokens = await issueTokens(app, user.id, userAgent);
  return { user: publicUser(user), ...tokens };
}

export async function logout(refreshToken: string) {
  // Dihapus: token yang sudah keluar bukan tanda pencurian bila dipakai lagi.
  await prisma.session.deleteMany({ where: { tokenHash: sha256(refreshToken), revokedAt: null } });
}

export async function logoutAll(userId: string) {
  await prisma.session.updateMany({ where: { userId, revokedAt: null }, data: FORCED_REVOKE() });
}

export async function forgotPassword(email: string, log: { info: (m: string) => void }) {
  const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  // Respons selalu sama, baik email terdaftar maupun tidak.
  if (!user) return;
  const token = randomToken();
  await prisma.passwordReset.create({
    data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + RESET_TTL_MINUTES * 60_000) },
  });
  const link = `${env.APP_URL.replace(/\/$/, '')}/reset-password?token=${encodeURIComponent(token)}`;
  await sendMail(
    {
      to: user.email,
      subject: 'Reset password Rupialog',
      text:
        `Halo ${user.name},\n\nKami menerima permintaan untuk mengatur ulang password akun Rupialog Anda.\n\n` +
        `Kode reset (berlaku ${RESET_TTL_MINUTES} menit):\n${token}\n\n` +
        `Di aplikasi, buka Lupa password → Masukkan kode reset, lalu tempel kode di atas.\n` +
        // Tautan hanya untuk versi web; di HP cukup pakai kode.
        (/^https:\/\//.test(env.APP_URL) ? `Atau buka tautan ini di browser: ${link}\n` : '') +
        `\nAbaikan email ini jika Anda tidak memintanya.`,
    },
    log,
  );
}

export async function resetPassword(token: string, newPassword: string) {
  const reset = await prisma.passwordReset.findUnique({ where: { tokenHash: sha256(token) } });
  if (!reset || reset.usedAt || reset.expiresAt < new Date()) {
    throw badRequest('Tautan reset tidak valid atau sudah kedaluwarsa. Silakan minta tautan baru.');
  }
  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction([
    prisma.user.update({ where: { id: reset.userId }, data: { passwordHash } }),
    prisma.passwordReset.update({ where: { id: reset.id }, data: { usedAt: new Date() } }),
    // Reset password mengeluarkan semua perangkat yang sedang masuk.
    prisma.session.updateMany({ where: { userId: reset.userId, revokedAt: null }, data: FORCED_REVOKE() }),
  ]);
}

/** Ganti password; semua sesi lain (perangkat lain) ikut dikeluarkan. */
export async function changePassword(userId: string, current: string, next: string, keepSessionId?: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await verifyPassword(current, user.passwordHash))) throw badRequest('Password saat ini salah.');
  await prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(next) } });
  await prisma.session.deleteMany({ where: { userId, revokedAt: null, ...(keepSessionId ? { NOT: { id: keepSessionId } } : {}) } });
}
