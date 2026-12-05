// SMTP mailer: env validation and message shape. nodemailer.createTransport is injected; no network.
import { describe, expect, it, vi } from 'vitest';
import { mailerFromEnv } from '../../../src/server/mailer';

const fake = () => {
  const sendMail = vi.fn(async () => ({}));
  const createTransport = vi.fn(() => ({ sendMail })) as never;
  return { sendMail, createTransport };
};
const ENV = { MAIL_TRANSPORT: 'smtp', SMTP_HOST: 'mailpit', SMTP_PORT: '1025', MAIL_FROM: 'NumeroUno <no-reply@localhost>' };

describe('smtp transport', () => {
  it('refuses without MAIL_FROM or SMTP_HOST, or with a bad port', () => {
    const { createTransport } = fake();
    expect(() => mailerFromEnv({ ...ENV, MAIL_FROM: '' }, createTransport)).toThrow(/MAIL_FROM/);
    expect(() => mailerFromEnv({ ...ENV, SMTP_HOST: undefined }, createTransport)).toThrow(/SMTP_HOST/);
    expect(() => mailerFromEnv({ ...ENV, SMTP_PORT: 'abc' }, createTransport)).toThrow(/SMTP_PORT/);
  });
  it('unknown transport still refuses', () => {
    expect(() => mailerFromEnv({ MAIL_TRANSPORT: 'carrier-pigeon' })).toThrow(/not supported/);
  });
  it('builds a mailer and sends Indonesian text+html with the link', async () => {
    const { sendMail, createTransport } = fake();
    await mailerFromEnv(ENV, createTransport).sendMagicLink('a@b.co', 'https://x/?magic=t&a=1');
    expect(createTransport).toHaveBeenCalledWith({ host: 'mailpit', port: 1025, secure: false });
    const m = (sendMail.mock.calls[0] as unknown as [Record<string, string>])[0];
    expect(m.to).toBe('a@b.co');
    expect(m.from).toBe(ENV.MAIL_FROM);
    expect(m.text).toContain('https://x/?magic=t&a=1');
    expect(m.text).toContain('berlaku 15 menit');
    expect(m.html).toContain('magic=t&amp;a=1');
  });
  it('passes auth only when SMTP_USER is set, and secure for 465', () => {
    const { createTransport } = fake();
    mailerFromEnv({ ...ENV, SMTP_PORT: undefined, SMTP_SECURE: 'true', SMTP_USER: 'u', SMTP_PASS: 'p' }, createTransport);
    expect(createTransport).toHaveBeenCalledWith({ host: 'mailpit', port: 465, secure: true, auth: { user: 'u', pass: 'p' } });
  });
});
