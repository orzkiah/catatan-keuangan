import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.ts';
import { env } from './env.ts';

// Satu instance per proses: setiap PrismaClient membuat pool koneksi sendiri.
const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });

// Foto profil (bisa ~1 MB) tidak ikut dimuat pada query pengguna biasa; minta dengan omit: { avatar: false }.
export const prisma = new PrismaClient({ adapter, omit: { user: { avatar: true } } });

export type Db = typeof prisma;

export async function checkDatabase(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}
