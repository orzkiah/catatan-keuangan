import nodemailer from 'nodemailer';
import { env } from '../env.ts';

export type Mail = { to: string; subject: string; text: string };

/** Kotak keluar di memori — dipakai uji otomatis untuk membaca email reset password. */
export const testOutbox: Mail[] = [];

const transporter = env.SMTP_HOST
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    })
  : null;

export async function sendMail(mail: Mail, log: { info: (msg: string) => void }) {
  if (env.NODE_ENV === 'test') {
    testOutbox.push(mail);
    return;
  }
  if (!transporter) {
    // Mode pengembangan tanpa SMTP: tampilkan isi email di log server.
    log.info(`[EMAIL tidak dikirim — SMTP belum diatur] Kepada: ${mail.to}\n${mail.subject}\n${mail.text}`);
    return;
  }
  await transporter.sendMail({ from: env.SMTP_FROM, ...mail });
}
