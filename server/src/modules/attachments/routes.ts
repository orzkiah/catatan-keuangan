// Lampiran transaksi: gambar (JPEG/PNG/WEBP/HEIC) atau PDF, maks. 5 MB, maks. 10 per transaksi.
// Isi berkas disimpan di kolom `data` (database), agar tetap aman di hosting tanpa disk permanen.
// Lampiran lama (data null) masih dibaca dari UPLOAD_DIR.
// Jenis berkas diperiksa dari isi (magic bytes), bukan dari nama/header saja.
// Berkas hanya bisa dibuka pemiliknya: lewat API ber-token, atau tautan bertanda tangan yang berlaku 10 menit
// (agar <Image>, browser, dan penampil PDF bisa membukanya tanpa header Authorization).
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import multipart from '@fastify/multipart';
import sharp from 'sharp';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Prisma } from '../../../generated/prisma/client.ts';
import { prisma } from '../../db.ts';
import { env } from '../../env.ts';
import { badRequest, notFound } from '../../lib/errors.ts';

export const MAX_SIZE = 5 * 1024 * 1024;
const MAX_PER_TX = 10;
/** Berkas disimpan di database yang dipakai bersama; satu pengguna tidak boleh menghabiskannya. ±150 foto struk setelah diperkecil. */
const MAX_PER_USER = 30 * 1024 * 1024;
const URL_TTL_SECONDS = 600;
const root = path.resolve(env.UPLOAD_DIR);

function sniff(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: '.jpg' };
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: '.png' };
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return { mime: 'image/webp', ext: '.webp' };
  if (buf.length >= 5 && buf.toString('ascii', 0, 5) === '%PDF-') return { mime: 'application/pdf', ext: '.pdf' };
  if (buf.length >= 12 && buf.toString('ascii', 4, 8) === 'ftyp' && /^(heic|heix|hevc|mif1|msf1)$/.test(buf.toString('ascii', 8, 12)))
    return { mime: 'image/heic', ext: '.heic' };
  return null;
}

/** Perkecil foto JPEG/PNG/WEBP sebelum disimpan di database (kuota Neon terbatas): sisi terpanjang `max` px, JPEG kualitas 75.
 *  HEIC dan PDF disimpan apa adanya; bila hasilnya tidak lebih kecil, berkas asli yang dipakai. */
export async function shrink(buf: Buffer, kind: { mime: string; ext: string }, max: number) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(kind.mime)) return { buf, kind };
  // Batas piksel: PNG kecil bisa mengembang jadi ratusan megapiksel dan menghabiskan memori server.
  const out = await sharp(buf, { limitInputPixels: 50_000_000 })
    .rotate()
    .resize(max, max, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 75, mozjpeg: true })
    .toBuffer()
    .catch(() => null);
  return out && out.length < buf.length ? { buf: out, kind: { mime: 'image/jpeg', ext: '.jpg' } } : { buf, kind };
}

const filePath = (key: string) => {
  const p = path.resolve(root, key);
  if (!p.startsWith(root + path.sep)) throw badRequest('Lokasi berkas tidak valid.');
  return p;
};

/** Hapus berkas fisik (dipanggil setelah baris DB terhapus). Gagal menghapus tidak menggagalkan permintaan. */
export async function removeFiles(keys: string[]) {
  await Promise.all(keys.map((k) => unlink(filePath(k)).catch(() => undefined)));
}

/** Kunci berkas milik transaksi tertentu — ambil SEBELUM transaksi dihapus (baris lampiran ikut terhapus cascade). */
export async function attachmentKeys(db: Prisma.TransactionClient | typeof prisma, transactionIds: string[], noteIds: string[] = []) {
  if (!transactionIds.length && !noteIds.length) return [];
  const rows = await db.attachment.findMany({
    where: { OR: [{ transactionId: { in: transactionIds } }, { noteId: { in: noteIds } }] },
    select: { storageKey: true },
  });
  return rows.map((r) => r.storageKey);
}

function sign(id: string, exp: number) {
  return createHmac('sha256', env.JWT_SECRET).update(`attachment:${id}:${exp}`).digest('base64url');
}
export function signedUrl(id: string) {
  const exp = Math.floor(Date.now() / 1000) + URL_TTL_SECONDS;
  return `/files/${id}?exp=${exp}&sig=${sign(id, exp)}`;
}

// Foto profil: tautan bertanda tangan per versi (berubah hanya saat foto diganti), sehingga bisa di-cache.
const avatarSig = (userId: string, v: number) => createHmac('sha256', env.JWT_SECRET).update(`avatar:${userId}:${v}`).digest('base64url');
export const avatarUrl = (userId: string, updatedAt: Date | null) =>
  updatedAt ? `/avatars/${userId}?v=${updatedAt.getTime()}&sig=${avatarSig(userId, updatedAt.getTime())}` : null;
const AVATAR_MAX = MAX_SIZE;

/** Kolom `data` (isi berkas) tidak ikut dimuat saat daftar/hapus agar ringan. */
const NO_DATA = { data: true } as const;
type Row = Omit<Awaited<ReturnType<typeof prisma.attachment.findFirstOrThrow>>, 'data'>;
const serialize = (a: Row) => ({
  id: a.id,
  fileName: a.fileName,
  mimeType: a.mimeType,
  size: a.size,
  isImage: a.mimeType.startsWith('image/'),
  url: signedUrl(a.id),
  createdAt: a.createdAt.toISOString(),
});

/** Rute publik (tanpa login) untuk tautan bertanda tangan. */
export async function fileRoutes(app: FastifyInstance) {
  app.get('/avatars/:id', async (req, reply) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const q = z.object({ v: z.coerce.number().int(), sig: z.string().min(10) }).safeParse(req.query);
    const expected = q.success ? avatarSig(id, q.data.v) : '';
    const valid = q.success && expected.length === q.data.sig.length && timingSafeEqual(Buffer.from(expected), Buffer.from(q.data.sig));
    if (!valid) throw notFound('Foto tidak ditemukan.');
    const u = await prisma.user.findUnique({ where: { id }, select: { avatar: true, avatarMime: true, avatarUpdatedAt: true } });
    if (!u?.avatar || u.avatarUpdatedAt?.getTime() !== q.data!.v) throw notFound('Foto tidak ditemukan.');
    return reply
      .header('Content-Type', u.avatarMime ?? 'image/jpeg')
      .header('Cache-Control', 'private, max-age=31536000, immutable')
      .header('Cross-Origin-Resource-Policy', 'cross-origin')
      .header('X-Content-Type-Options', 'nosniff')
      .send(Buffer.from(u.avatar));
  });

  app.get('/files/:id', async (req, reply) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const q = z.object({ exp: z.coerce.number().int(), sig: z.string().min(10), download: z.coerce.boolean().optional() }).safeParse(req.query);
    const expected = q.success ? sign(id, q.data.exp) : '';
    const valid =
      q.success &&
      q.data.exp >= Math.floor(Date.now() / 1000) &&
      expected.length === q.data.sig.length &&
      timingSafeEqual(Buffer.from(expected), Buffer.from(q.data.sig));
    if (!valid) throw notFound('Tautan lampiran tidak valid atau sudah kedaluwarsa.');
    const a = await prisma.attachment.findUnique({ where: { id } });
    if (!a) throw notFound('Lampiran tidak ditemukan.');
    const buf = a.data ? Buffer.from(a.data) : await readFile(filePath(a.storageKey)).catch(() => null);
    if (!buf) throw notFound('Berkas lampiran tidak ditemukan di server.');
    const safeName = a.fileName.replace(/["\\\r\n]/g, '_');
    return reply
      .header('Content-Type', a.mimeType)
      .header('Content-Disposition', `${q.data!.download ? 'attachment' : 'inline'}; filename="${safeName}"`)
      .header('Cache-Control', 'private, max-age=300')
      .header('Cross-Origin-Resource-Policy', 'cross-origin')
      .header('X-Content-Type-Options', 'nosniff')
      .send(buf);
  });
}

export async function attachmentRoutes(app: FastifyInstance) {
  await app.register(multipart, { limits: { fileSize: MAX_SIZE, files: 1, fields: 5 } });

  // ---- Foto profil ----
  app.post('/me/avatar', async (req) => {
    const file = await req.file({ limits: { fileSize: AVATAR_MAX } });
    if (!file) throw badRequest('Pilih foto terlebih dahulu.');
    const buf = await file.toBuffer().catch(() => {
      throw badRequest('Ukuran foto maksimal 5 MB.');
    });
    const sniffed = sniff(buf);
    if (!sniffed || !['image/jpeg', 'image/png', 'image/webp'].includes(sniffed.mime)) throw badRequest('Foto harus berformat JPG, PNG, atau WEBP.');
    const { buf: small, kind } = await shrink(buf, sniffed, 512);
    const u = await prisma.user.update({
      where: { id: req.userId },
      data: { avatar: new Uint8Array(small), avatarMime: kind.mime, avatarUpdatedAt: new Date() },
      select: { id: true, avatarUpdatedAt: true },
    });
    return { avatarUrl: avatarUrl(u.id, u.avatarUpdatedAt) };
  });

  app.delete('/me/avatar', async (req, reply) => {
    await prisma.user.update({ where: { id: req.userId }, data: { avatar: null, avatarMime: null, avatarUpdatedAt: null } });
    return reply.status(204).send();
  });

  // Lampiran dapat dimiliki transaksi atau catatan; pemiliknya selalu diperiksa terhadap pengguna yang login.
  const owners = {
    transactions: { field: 'transactionId', label: 'Transaksi', check: (userId: string, id: string) => prisma.transaction.count({ where: { id, userId } }) },
    notes: { field: 'noteId', label: 'Catatan', check: (userId: string, id: string) => prisma.note.count({ where: { id, userId } }) },
  } as const;
  type OwnerKind = keyof typeof owners;

  const owned = async (kind: OwnerKind, userId: string, id: string) => {
    if (!(await owners[kind].check(userId, id))) throw notFound(`${owners[kind].label} tidak ditemukan.`);
    return { [owners[kind].field]: id } as { transactionId: string } | { noteId: string };
  };

  for (const kind of Object.keys(owners) as OwnerKind[]) {
    app.get(`/${kind}/:id/attachments`, async (req) => {
      const { id } = z.object({ id: z.uuid() }).parse(req.params);
      const where = await owned(kind, req.userId, id);
      const rows = await prisma.attachment.findMany({ where, omit: NO_DATA, orderBy: { createdAt: 'asc' } });
      return { items: rows.map(serialize) };
    });

    app.post(`/${kind}/:id/attachments`, async (req, reply) => {
      const { id } = z.object({ id: z.uuid() }).parse(req.params);
      const where = await owned(kind, req.userId, id);
      if (!req.isMultipart()) throw badRequest('Kirim berkas sebagai multipart/form-data dengan nama field "file".');
      const count = await prisma.attachment.count({ where });
      if (count >= MAX_PER_TX) throw badRequest(`Maksimal ${MAX_PER_TX} lampiran per ${owners[kind].label.toLowerCase()}.`);
      const used = await prisma.attachment.aggregate({ where: { userId: req.userId }, _sum: { size: true } });
      if ((used._sum.size ?? 0) >= MAX_PER_USER) throw badRequest('Ruang lampiran Anda sudah penuh (30 MB). Hapus lampiran lama untuk menambah yang baru.');
      const file = await req.file();
      if (!file) throw badRequest('Berkas belum dipilih.');
      const buf = await file.toBuffer().catch((e: { code?: string }) => {
        if (e.code === 'FST_REQ_FILE_TOO_LARGE') throw badRequest('Ukuran berkas maksimal 5 MB.');
        throw e;
      });
      if (file.file.truncated) throw badRequest('Ukuran berkas maksimal 5 MB.');
      if (buf.length === 0) throw badRequest('Berkas kosong.');
      const detected = sniff(buf);
      if (!detected) throw badRequest('Jenis berkas tidak didukung. Gunakan gambar (JPG, PNG, WEBP, HEIC) atau PDF.');
      const { buf: data, kind: sniffed } = await shrink(buf, detected, 1600);
      const key = `${req.userId}/${randomUUID()}${sniffed.ext}`;
      const base = (file.filename || 'lampiran').replace(/[/\\]/g, '_').replace(/\.[^.]*$/, '');
      const name = `${base.slice(0, 190)}${sniffed.ext}`;
      const a = await prisma.attachment.create({
        data: { userId: req.userId, ...where, fileName: name, mimeType: sniffed.mime, size: data.length, storageKey: key, data: new Uint8Array(data) },
        omit: NO_DATA,
      });
      return reply.status(201).send({ attachment: serialize(a) });
    });
  }

  app.delete('/attachments/:id', async (req, reply) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const a = await prisma.attachment.findFirst({ where: { id, userId: req.userId }, omit: NO_DATA });
    if (!a) throw notFound('Lampiran tidak ditemukan.');
    await prisma.attachment.delete({ where: { id } });
    await removeFiles([a.storageKey]);
    return reply.status(204).send();
  });
}
