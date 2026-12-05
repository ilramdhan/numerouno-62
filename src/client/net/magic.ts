// Email magic link (M3-E1-S02, ADR-009): request from the lobby form; on boot `?magic=<token>` is POSTed to verify
// (a POST, so an email scanner that prefetches the link cannot burn the token). Same-origin only, like ensureGuest.
import { resolveWsUrl } from './helpers';

export const apiUrl = (path: string): string | null => {
  const u = new URL(resolveWsUrl(location.search, import.meta.env.VITE_WS_URL as string | undefined));
  u.protocol = u.protocol === 'wss:' ? 'https:' : 'http:';
  return u.origin === location.origin ? u.origin + path : null; // dev (vite vs :8080): the cookie would not stick
};
const send = async (path: string, body: unknown): Promise<boolean> => {
  try {
    const url = apiUrl(path);
    return !!url && (await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).ok;
  } catch { return false; }
};

/** Asks the server to email a sign-in link. True when accepted (the server answers 200 whether or not the address is known). */
export const requestMagicLink = (email: string): Promise<boolean> => send('/api/auth/magic/request', { email });

/** If the URL carries `?magic=`, strips it and verifies it. Null when absent; else whether sign-in worked. */
export async function consumeMagicParam(): Promise<boolean | null> {
  const p = new URLSearchParams(location.search), token = p.get('magic');
  if (token === null) return null;
  p.delete('magic');
  const q = p.toString();
  history.replaceState(null, '', location.pathname + (q ? `?${q}` : '') + location.hash);
  return send('/api/auth/magic/verify', { token });
}

/** Which sign-in methods the server offers; both false when it is unreachable or accounts are off. */
export async function fetchProviders(): Promise<{ google: boolean; magic: boolean }> {
  try {
    const url = apiUrl('/api/auth/providers');
    const r = url ? await fetch(url, { credentials: 'same-origin' }) : null;
    return r?.ok ? await r.json() as { google: boolean; magic: boolean } : { google: false, magic: false };
  } catch { return { google: false, magic: false }; }
}

/** The Google sign-in entry (a top-level navigation, so the redirect round trip works); null off same-origin. */
export const googleStartUrl = (): string | null => apiUrl('/api/auth/google/start');

/** If the URL carries `?login=ok|fail` (the Google callback's redirect), strips it and returns it as a boolean; else null. */
export function consumeLoginParam(): boolean | null {
  const p = new URLSearchParams(location.search), v = p.get('login');
  if (v !== 'ok' && v !== 'fail') return null;
  p.delete('login');
  const q = p.toString();
  history.replaceState(null, '', location.pathname + (q ? `?${q}` : '') + location.hash);
  return v === 'ok';
}
