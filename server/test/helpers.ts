import { buildApp } from '../src/app.ts';
import { prisma } from '../src/db.ts';

export type App = Awaited<ReturnType<typeof buildApp>>;

export async function createTestApp() {
  return buildApp();
}

/** Kosongkan seluruh data (hanya di database uji). */
export async function resetDb() {
  if (!process.env.DATABASE_URL?.includes('monex_test')) throw new Error('resetDb hanya boleh di database uji!');
  await prisma.$executeRawUnsafe('TRUNCATE TABLE users CASCADE');
}

let counter = 0;

export async function registerUser(app: App, name = 'Pengguna Uji') {
  counter += 1;
  const email = `user${counter}_${Date.now()}@contoh.id`;
  const res = await app.inject({ method: 'POST', url: '/auth/register', payload: { name, email, password: 'rahasia123' } });
  if (res.statusCode !== 201) throw new Error(`register gagal: ${res.body}`);
  const body = res.json();
  const token: string = body.accessToken;
  const auth = { authorization: `Bearer ${token}` };
  const call = async (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: unknown) =>
    app.inject({ method, url, headers: auth, ...(payload !== undefined ? { payload: payload as object } : {}) });
  const cats = (await call('GET', '/categories')).json().items as { id: string; name: string; type: string; subcategories: { id: string; name: string }[] }[];
  const accounts = (await call('GET', '/accounts')).json().items as { id: string; name: string }[];
  return {
    email,
    token,
    refreshToken: body.refreshToken as string,
    user: body.user,
    call,
    cash: accounts[0]!,
    category: (name: string) => {
      const c = cats.find((x) => x.name === name);
      if (!c) throw new Error(`kategori ${name} tidak ada`);
      return c;
    },
  };
}
