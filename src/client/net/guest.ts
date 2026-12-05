// Guest session bootstrap (M3-E1-S01, ADR-009): a device key in localStorage, then POST /api/guest so the server sets
// the httpOnly session cookie before the WebSocket opens. Every failure is swallowed: no DB (503), cross-origin dev
// server, offline or blocked storage all fall back to anonymous play exactly as in M2.

const KEY = 'nu62.device';

/** The stored device key, created on first use (16 random bytes, base64url). A fresh, unsaved key if storage is blocked. */
export function deviceKey(): string {
  try {
    const k = localStorage.getItem(KEY);
    if (k && /^[A-Za-z0-9_-]{22,64}$/.test(k)) return k;
  } catch { /* storage blocked: session-only guest */ }
  const k = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  try { localStorage.setItem(KEY, k); } catch { /* ignore */ }
  return k;
}

/** Signs in as a guest when the game server shares this page's origin (behind Caddy); resolves either way. */
export async function ensureGuest(wsUrl: string, name: string | null): Promise<void> {
  try {
    const u = new URL(wsUrl);
    u.protocol = u.protocol === 'wss:' ? 'https:' : 'http:';
    if (u.origin !== location.origin) return; // dev (vite :5173 vs ws :8080): the cookie could not ride the socket anyway
    await fetch(`${u.origin}/api/guest`, {
      method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ deviceKey: deviceKey(), ...(name ? { name } : {}) }),
    });
  } catch { /* offline / no server: anonymous */ }
}
