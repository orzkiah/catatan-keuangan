// Catatan keuangan: harian, pengeluaran, pemasukan, rencana, kebutuhan bulanan — dengan tag, lampiran, dan pencarian.
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { isValidISODate, todayJakarta } from '../../../../shared/dates.ts';
import type { Prisma } from '../../../generated/prisma/client.ts';
import { prisma } from '../../db.ts';
import { notFound } from '../../lib/errors.ts';
import { isoDate, toDbDate } from '../../lib/serialize.ts';
import { attachmentKeys, removeFiles } from '../attachments/routes.ts';

const isoDateSchema = z.string().refine(isValidISODate, 'Tanggal tidak valid.');
const Kind = z.enum(['DAILY', 'EXPENSE', 'INCOME', 'PLAN', 'MONTHLY_NEEDS']);

const NoteBody = z.object({
  title: z.string().trim().min(1, 'Judul wajib diisi.').max(120, 'Judul maksimal 120 karakter.'),
  content: z.string().max(10_000, 'Isi catatan maksimal 10.000 karakter.').default(''),
  kind: Kind.default('DAILY'),
  noteDate: isoDateSchema.optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(10, 'Maksimal 10 tag.').default([]),
});

const include = {
  tags: { include: { tag: { select: { name: true } } } },
  _count: { select: { attachments: true } },
} satisfies Prisma.NoteInclude;
type Row = Prisma.NoteGetPayload<{ include: typeof include }>;

const serialize = (n: Row) => ({
  id: n.id,
  title: n.title,
  content: n.content,
  kind: n.kind,
  noteDate: isoDate(n.noteDate),
  tags: n.tags.map((t) => t.tag.name).sort(),
  attachmentCount: n._count.attachments,
  createdAt: n.createdAt.toISOString(),
  updatedAt: n.updatedAt.toISOString(),
});

async function tagIds(tx: Prisma.TransactionClient, userId: string, names: string[]) {
  const ids: string[] = [];
  for (const name of [...new Set(names.map((n) => n.toLowerCase()))]) {
    ids.push((await tx.tag.upsert({ where: { userId_name: { userId, name } }, update: {}, create: { userId, name } })).id);
  }
  return ids;
}

async function owned(userId: string, id: string) {
  const n = await prisma.note.findFirst({ where: { id, userId }, include });
  if (!n) throw notFound('Catatan tidak ditemukan.');
  return n;
}

export async function noteRoutes(app: FastifyInstance) {
  app.get('/notes', async (req) => {
    const q = z
      .object({
        search: z.string().trim().max(100).optional(),
        kind: Kind.optional(),
        tag: z.string().trim().max(40).optional(),
        from: isoDateSchema.optional(),
        to: isoDateSchema.optional(),
        limit: z.coerce.number().int().min(1).max(200).default(100),
      })
      .parse(req.query);
    const and: Prisma.NoteWhereInput[] = [{ userId: req.userId }];
    if (q.kind) and.push({ kind: q.kind });
    if (q.tag) and.push({ tags: { some: { tag: { name: q.tag.toLowerCase() } } } });
    if (q.from || q.to) and.push({ noteDate: { ...(q.from ? { gte: toDbDate(q.from) } : {}), ...(q.to ? { lte: toDbDate(q.to) } : {}) } });
    if (q.search)
      and.push({
        OR: [
          { title: { contains: q.search, mode: 'insensitive' } },
          { content: { contains: q.search, mode: 'insensitive' } },
          { tags: { some: { tag: { name: { contains: q.search.toLowerCase() } } } } },
        ],
      });
    const [rows, tags] = await Promise.all([
      prisma.note.findMany({ where: { AND: and }, include, orderBy: [{ noteDate: 'desc' }, { updatedAt: 'desc' }], take: q.limit }),
      prisma.tag.findMany({ where: { userId: req.userId, notes: { some: {} } }, select: { name: true }, orderBy: { name: 'asc' } }),
    ]);
    return { items: rows.map(serialize), tags: tags.map((t) => t.name) };
  });

  app.get('/notes/:id', async (req) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    return { note: serialize(await owned(req.userId, id)) };
  });

  app.post('/notes', async (req, reply) => {
    const v = NoteBody.parse(req.body);
    const userId = req.userId;
    const n = await prisma.$transaction(async (tx) => {
      const ids = await tagIds(tx, userId, v.tags);
      return tx.note.create({
        data: { userId, title: v.title, content: v.content, kind: v.kind, noteDate: toDbDate(v.noteDate ?? todayJakarta()), tags: { create: ids.map((tagId) => ({ tagId })) } },
        include,
      });
    });
    return reply.status(201).send({ note: serialize(n) });
  });

  app.put('/notes/:id', async (req) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    await owned(req.userId, id);
    const v = NoteBody.parse(req.body);
    const userId = req.userId;
    const n = await prisma.$transaction(async (tx) => {
      const ids = await tagIds(tx, userId, v.tags);
      await tx.noteTag.deleteMany({ where: { noteId: id } });
      return tx.note.update({
        where: { id },
        data: { title: v.title, content: v.content, kind: v.kind, ...(v.noteDate ? { noteDate: toDbDate(v.noteDate) } : {}), tags: { create: ids.map((tagId) => ({ tagId })) } },
        include,
      });
    });
    return { note: serialize(n) };
  });

  app.delete('/notes/:id', async (req, reply) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    await owned(req.userId, id);
    const files = await attachmentKeys(prisma, [], [id]);
    await prisma.note.delete({ where: { id } });
    await removeFiles(files);
    return reply.status(204).send();
  });
}
