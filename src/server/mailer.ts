// Outgoing email (M3-E1-S02). Only a DEV log transport exists; the real provider is not chosen yet.

/** Sends transactional mail. */
export interface Mailer { sendMagicLink(email: string, url: string): Promise<void> }

/** DEV transport: prints the link to the server log. Never use in production: anyone with log access can sign in. */
export const logMailer: Mailer = {
  async sendMagicLink(email, url) { console.log(`[DEV MAIL] magic link for ${email}: ${url}`); },
};

/**
 * The mailer for `MAIL_TRANSPORT` (unset or `log` = logMailer). Anything else throws so the server refuses to start.
 * ponytail: add a provider here (e.g. a `resend`/`smtp` case returning a Mailer) once the user picks one; nothing else changes.
 */
export function mailerFromEnv(env: Record<string, string | undefined>): Mailer {
  const t = env.MAIL_TRANSPORT;
  if (!t || t === 'log') return logMailer;
  throw new Error(`MAIL_TRANSPORT=${t} is not supported: no email provider is configured yet (only "log" for dev)`);
}
