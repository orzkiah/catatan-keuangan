import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { isValidISODate, todayJakarta } from '../../../../shared/dates.ts';
import { cycleEnd, cycleStart } from '../../../../shared/periods.ts';
import { prisma } from '../../db.ts';
import { badRequest, conflict, notFound } from '../../lib/errors.ts';
import { toDbDate } from '../../lib/serialize.ts';

const color = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Warna harus format #RRGGBB.');
const name = z.string().trim().min(1, 'Nama wajib diisi.').max(60);
const isoDateSchema = z.string().refine(isValidISODate, 'Tanggal tidak valid.');

const CategoryBody = z.object({
  name,
  type: z.enum(['INCOME', 'EXPENSE']),
  color: color.default('#2D4BFF'),
  icon: z.string().max(40).default('tag'),
  subcategories: z.array(name).max(30).optional(),
});
const CategoryUpdate = z.object({ name: name.optional(), color: color.optional(), icon: z.string().max(40).optional() });

export async function getOwnedCategory(userId: string, id: string) {
  const c = await prisma.category.findFirst({ where: { id, userId } });
  if (!c) throw notFound('Kategori tidak ditemukan.');
  return c;
}

async function getOwnedSubcategory(userId: string, id: string) {
  const s = await prisma.subcategory.findFirst({ where: { id, category: { userId } } });
  if (!s) throw notFound('Subkategori tidak ditemukan.');
  return s;
}

export async function categoryRoutes(app: FastifyInstance) {
  /** Daftar kategori + subkategori + total & persentase pemakaian dalam periode (default bulan ini, mulai tanggal gajian). */
  app.get('/categories', async (req) => {
    const q = z
      .object({ type: z.enum(['INCOME', 'EXPENSE']).optional(), from: isoDateSchema.optional(), to: isoDateSchema.optional() })
      .parse(req.query);
    const today = todayJakarta();
    const { paydayDay } = await prisma.user.findUniqueOrThrow({ where: { id: req.userId }, select: { paydayDay: true } });
    const from = q.from ?? cycleStart(today, paydayDay);
    const to = q.to ?? cycleEnd(today, paydayDay);
    const categories = await prisma.category.findMany({
      where: { userId: req.userId, ...(q.type ? { type: q.type } : {}) },
      include: { subcategories: { orderBy: { name: 'asc' } } },
      orderBy: [{ type: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
    });
    // "Lainnya" selalu penutup, juga di bawah kategori buatan pengguna.
    const last = (c: { isSystem: boolean; name: string }) => Number(c.isSystem && /lainnya$/i.test(c.name));
    categories.sort((a, b) => (a.type === b.type ? last(a) - last(b) : 0));
    const usage = await prisma.transaction.groupBy({
      by: ['categoryId'],
      where: {
        userId: req.userId,
        status: 'COMPLETED',
        type: { in: ['INCOME', 'EXPENSE'] },
        date: { gte: toDbDate(from), lte: toDbDate(to) },
      },
      _sum: { amount: true },
      _count: { _all: true },
    });
    const allTime = await prisma.transaction.groupBy({
      by: ['categoryId'],
      where: { userId: req.userId, categoryId: { not: null } },
      _count: { _all: true },
    });
    const usageMap = new Map(usage.map((u) => [u.categoryId, u]));
    const totals = { INCOME: 0, EXPENSE: 0 };
    for (const c of categories) totals[c.type] += Number(usageMap.get(c.id)?._sum.amount ?? 0);
    return {
      period: { from, to },
      items: categories.map((c) => {
        const total = Number(usageMap.get(c.id)?._sum.amount ?? 0);
        return {
          id: c.id,
          name: c.name,
          type: c.type,
          color: c.color,
          icon: c.icon,
          isSystem: c.isSystem,
          subcategories: c.subcategories.map((s) => ({ id: s.id, name: s.name })),
          total,
          count: usageMap.get(c.id)?._count._all ?? 0,
          percentage: totals[c.type] ? Math.round((total / totals[c.type]) * 1000) / 10 : 0,
          transactionCount: allTime.find((a) => a.categoryId === c.id)?._count._all ?? 0,
        };
      }),
    };
  });

  app.post('/categories', async (req, reply) => {
    const body = CategoryBody.parse(req.body);
    const subs = [...new Set((body.subcategories ?? []).map((s) => s.trim()))];
    const max = await prisma.category.aggregate({ where: { userId: req.userId }, _max: { sortOrder: true } });
    const c = await prisma.category.create({
      data: {
        userId: req.userId,
        name: body.name,
        type: body.type,
        color: body.color,
        icon: body.icon,
        sortOrder: (max._max.sortOrder ?? 0) + 1,
        subcategories: { create: subs.map((name) => ({ name })) },
      },
      include: { subcategories: true },
    });
    return reply.status(201).send({ category: c });
  });

  app.put('/categories/:id', async (req) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    await getOwnedCategory(req.userId, id);
    const body = CategoryUpdate.parse(req.body);
    const c = await prisma.category.update({ where: { id }, data: body, include: { subcategories: true } });
    return { category: c };
  });

  /**
   * Hapus kategori. Jika sudah dipakai transaksi/anggaran/berulang, wajib memilih kategori pengganti
   * (jenis sama) lewat ?reassignTo=<id>. Semua dipindahkan dalam satu transaksi database.
   */
  app.delete('/categories/:id', async (req, reply) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const { reassignTo } = z.object({ reassignTo: z.uuid().optional() }).parse(req.query);
    const cat = await getOwnedCategory(req.userId, id);
    const [txCount, recCount] = await Promise.all([
      prisma.transaction.count({ where: { userId: req.userId, categoryId: id } }),
      prisma.recurringTransaction.count({ where: { userId: req.userId, categoryId: id } }),
    ]);
    if ((txCount || recCount) && !reassignTo) {
      throw conflict(`Kategori dipakai oleh ${txCount} transaksi. Pilih kategori pengganti sebelum menghapus.`, {
        transactions: txCount,
        recurring: recCount,
      });
    }
    if (reassignTo) {
      if (reassignTo === id) throw badRequest('Kategori pengganti harus berbeda.');
      const target = await getOwnedCategory(req.userId, reassignTo);
      if (target.type !== cat.type) throw badRequest('Kategori pengganti harus berjenis sama.');
      await prisma.$transaction(async (tx) => {
        await tx.transaction.updateMany({ where: { userId: req.userId, categoryId: id }, data: { categoryId: reassignTo, subcategoryId: null } });
        await tx.recurringTransaction.updateMany({ where: { userId: req.userId, categoryId: id }, data: { categoryId: reassignTo, subcategoryId: null } });
        // Batas anggaran kategori lama digabung ke kategori pengganti.
        const lines = await tx.budgetCategory.findMany({ where: { categoryId: id } });
        for (const line of lines) {
          const existing = await tx.budgetCategory.findUnique({ where: { budgetId_categoryId: { budgetId: line.budgetId, categoryId: reassignTo } } });
          if (existing) await tx.budgetCategory.update({ where: { id: existing.id }, data: { limit: existing.limit + line.limit } });
          else await tx.budgetCategory.create({ data: { budgetId: line.budgetId, categoryId: reassignTo, limit: line.limit } });
        }
        await tx.category.delete({ where: { id } });
      });
    } else {
      await prisma.category.delete({ where: { id } });
    }
    return reply.status(204).send();
  });

  app.post('/categories/:id/subcategories', async (req, reply) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    await getOwnedCategory(req.userId, id);
    const body = z.object({ name }).parse(req.body);
    const s = await prisma.subcategory.create({ data: { categoryId: id, name: body.name } });
    return reply.status(201).send({ subcategory: { id: s.id, name: s.name } });
  });

  app.put('/subcategories/:id', async (req) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    await getOwnedSubcategory(req.userId, id);
    const body = z.object({ name }).parse(req.body);
    const s = await prisma.subcategory.update({ where: { id }, data: { name: body.name } });
    return { subcategory: { id: s.id, name: s.name } };
  });

  /** Transaksi dengan subkategori ini tetap ada; subkategorinya menjadi kosong. */
  app.delete('/subcategories/:id', async (req, reply) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    await getOwnedSubcategory(req.userId, id);
    await prisma.subcategory.delete({ where: { id } });
    return reply.status(204).send();
  });
}
