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
  if (env.BREVO_API_KEY) {
    // "Nama <email>" atau "email" → pengirim Brevo (alamat harus sudah diverifikasi di Brevo).
    const m = env.SMTP_FROM.match(/^\s*(.*?)\s*<(.+)>\s*$/);
    const sender = m ? { name: m[1] || 'Rupialog', email: m[2] } : { name: 'Rupialog', email: env.SMTP_FROM.trim() };
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender, to: [{ email: mail.to }], subject: mail.subject, textContent: mail.text }),
    });
    if (!res.ok) throw new Error(`Brevo menolak email (${res.status}): ${await res.text()}`);
    return;
  }
  if (!transporter) {
    // Mode pengembangan tanpa SMTP: tampilkan isi email di log server.
    log.info(`[EMAIL tidak dikirim — SMTP belum diatur] Kepada: ${mail.to}\n${mail.subject}\n${mail.text}`);
    return;
  }
  await transporter.sendMail({ from: env.SMTP_FROM, ...mail });
}
