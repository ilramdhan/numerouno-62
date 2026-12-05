// Outgoing email (M3-E1-S02): a DEV log transport and a real SMTP transport (Mailpit locally, any SMTP provider later).
import nodemailer from 'nodemailer';

/** Sends transactional mail. */
export interface Mailer { sendMagicLink(email: string, url: string): Promise<void> }

/** DEV transport: prints the link to the server log. Never use in production: anyone with log access can sign in. */
export const logMailer: Mailer = {
  async sendMagicLink(email, url) { console.log(`[DEV MAIL] magic link for ${email}: ${url}`); },
};

/** Minutes a magic link stays valid; keep in step with the TTL in magic.ts. */
const LINK_MINUTES = 15;

const esc = (x: string) => x.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** SMTP transport over nodemailer (STARTTLS/AUTH/465 handled by it). `createTransport` is injectable for tests. */
export function smtpMailer(
  env: Record<string, string | undefined>,
  createTransport: typeof nodemailer.createTransport = nodemailer.createTransport,
): Mailer {
  const from = env.MAIL_FROM;
  if (!from) throw new Error('MAIL_TRANSPORT=smtp needs MAIL_FROM (for example "NumeroUno <no-reply@example.com>")');
  const host = env.SMTP_HOST;
  if (!host) throw new Error('MAIL_TRANSPORT=smtp needs SMTP_HOST');
  const secure = env.SMTP_SECURE === 'true';
  const port = env.SMTP_PORT ? Number(env.SMTP_PORT) : secure ? 465 : 587;
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`SMTP_PORT=${env.SMTP_PORT} is not a valid port`);
  const transport = createTransport({
    host, port, secure,
    ...(env.SMTP_USER ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS ?? '' } } : {}),
  });
  return {
    async sendMagicLink(email, url) {
      await transport.sendMail({
        from, to: email,
        subject: 'Link masuk NumeroUno +62',
        text: `Halo!\n\nKlik link ini untuk masuk ke NumeroUno +62:\n${url}\n\nLink berlaku ${LINK_MINUTES} menit dan hanya bisa dipakai sekali. Abaikan email ini jika kamu tidak memintanya.`,
        html: `<p>Halo!</p><p><a href="${esc(url)}">Masuk ke NumeroUno +62</a></p><p>Atau salin link ini: ${esc(url)}</p><p>Link berlaku ${LINK_MINUTES} menit dan hanya bisa dipakai sekali. Abaikan email ini jika kamu tidak memintanya.</p>`,
      });
    },
  };
}

/** The mailer for `MAIL_TRANSPORT` (unset or `log` = logMailer, `smtp` = smtpMailer). Anything else throws so the server refuses to start. */
export function mailerFromEnv(
  env: Record<string, string | undefined>,
  createTransport?: typeof nodemailer.createTransport,
): Mailer {
  const t = env.MAIL_TRANSPORT;
  if (!t || t === 'log') return logMailer;
  if (t === 'smtp') return smtpMailer(env, createTransport);
  throw new Error(`MAIL_TRANSPORT=${t} is not supported (use "log" or "smtp")`);
}
