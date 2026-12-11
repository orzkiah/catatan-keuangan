import { buildApp } from './app.ts';
import { prisma } from './db.ts';
import { env } from './env.ts';
import { startScheduler } from './services/reminders.ts';

const app = await buildApp();

let stopScheduler: (() => void) | undefined;

const shutdown = async (signal: string) => {
  stopScheduler?.();
  app.log.info(`${signal} diterima, menutup server...`);
  await app.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

try {
  await app.listen({ port: env.PORT, host: env.HOST });
  stopScheduler = startScheduler(app.log);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
