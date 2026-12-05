// OAuth sign-in providers (M3-E1-S03, ADR-009): authorization-code flow with PKCE, fetch + node:crypto only.

/** The identity a provider vouches for. `subject` is the provider's stable user id. */
export interface OAuthIdentity { subject: string; email: string | null; emailVerified: boolean }

/** One OAuth provider; the routes in auth.ts stay provider-agnostic. */
export interface OAuthProvider {
  /** The URL to send the browser to. */
  authUrl(state: string, codeChallenge: string, redirectUri: string): string;
  /** Trades the callback `code` for the verified identity. Throws on any failure. */
  exchange(code: string, codeVerifier: string, redirectUri: string): Promise<OAuthIdentity>;
}

import { createHash } from 'node:crypto';

/** PKCE S256: base64url(sha256(verifier)). */
export const pkceChallenge = (verifier: string): string => createHash('sha256').update(verifier).digest('base64url');

/** Google as an OAuth provider. `fetchFn` and `nowMs` are injectable for tests. */
export function googleProvider(clientId: string, clientSecret: string, fetchFn: typeof fetch = fetch, nowMs: () => number = Date.now): OAuthProvider {
  return {
    authUrl(state, codeChallenge, redirectUri) {
      const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      for (const [k, v] of Object.entries({
        client_id: clientId, redirect_uri: redirectUri, response_type: 'code', scope: 'openid email', state,
        code_challenge: codeChallenge, code_challenge_method: 'S256',
      })) u.searchParams.set(k, v);
      return u.href;
    },
    async exchange(code, codeVerifier, redirectUri) {
      const r = await fetchFn('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code', code_verifier: codeVerifier }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!r.ok) throw new Error(`google token endpoint ${r.status}`);
      const idToken = ((await r.json()) as { id_token?: unknown }).id_token;
      if (typeof idToken !== 'string') throw new Error('no id_token');
      // The id_token arrived straight from Google's token endpoint over TLS in the code flow, so its signature need not
      // be re-verified (OIDC Core 3.1.3.7 step 6); we still check iss, aud and exp.
      const c = JSON.parse(Buffer.from(idToken.split('.')[1] ?? '', 'base64url').toString('utf8')) as Record<string, unknown>;
      if (c.iss !== 'accounts.google.com' && c.iss !== 'https://accounts.google.com') throw new Error('bad iss');
      if (c.aud !== clientId) throw new Error('bad aud');
      if (typeof c.exp !== 'number' || c.exp * 1000 <= nowMs()) throw new Error('expired id_token');
      if (typeof c.sub !== 'string' || !c.sub) throw new Error('no sub');
      return {
        subject: c.sub,
        email: typeof c.email === 'string' ? c.email.toLowerCase() : null,
        emailVerified: c.email_verified === true || c.email_verified === 'true',
      };
    },
  };
}

/** Google when GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are both set; else undefined (routes answer 503, button hidden). */
export function oauthFromEnv(env: Record<string, string | undefined>): OAuthProvider | undefined {
  return env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? googleProvider(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET) : undefined;
}
