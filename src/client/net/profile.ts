// M3-E5-S02 profile client: same-origin GET /api/me and POST /api/profile. Caches the avatar id for the 3D table.
import { apiUrl } from './magic';

export interface Profile { displayName: string; isGuest: boolean; avatarId: string | null; renameAvailableAt: number | null }
/** `off` = no accounts here, `auth` = no session, `cooldown` = rename locked until `until` (ms), `bad` = server refused the input. */
export type SaveResult = { kind: 'ok'; profile: Profile } | { kind: 'off' } | { kind: 'auth' } | { kind: 'cooldown'; until: number } | { kind: 'bad'; error: string } | { kind: 'error' };

let own: string | null = null;
/** The signed-in user's avatar id as last seen (null until fetched or when unset). */
export const ownAvatarId = (): string | null => own;
const take = (j: { user: { displayName: string; isGuest: boolean }; avatarId: string | null; renameAvailableAt: number | null }): Profile => {
  own = j.avatarId;
  return { displayName: j.user.displayName, isGuest: j.user.isGuest, avatarId: j.avatarId, renameAvailableAt: j.renameAvailableAt };
};

/** The session user's profile, or null when there is none (no accounts, no session, offline). */
export async function fetchProfile(): Promise<Profile | null> {
  const url = apiUrl('/api/me');
  if (!url) return null;
  try {
    const r = await fetch(url, { credentials: 'same-origin' });
    if (r.ok) return take(await r.json());
    await r.body?.cancel(); // finish the 401/503 response (an unread body keeps the request open; Playwright networkidle waits on it)
    return null;
  } catch { return null; }
}

/** Saves a new display name and/or avatar id. */
export async function saveProfile(p: { displayName?: string; avatarId?: string }): Promise<SaveResult> {
  const url = apiUrl('/api/profile');
  if (!url) return { kind: 'off' };
  try {
    const r = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(p) });
    if (r.ok) return { kind: 'ok', profile: take(await r.json()) };
    if (r.status === 503) return { kind: 'off' };
    if (r.status === 401) return { kind: 'auth' };
    const j = await r.json().catch(() => ({})) as { error?: string; until?: number };
    if (r.status === 429 && typeof j.until === 'number') return { kind: 'cooldown', until: j.until };
    return r.status === 400 ? { kind: 'bad', error: j.error ?? '' } : { kind: 'error' };
  } catch { return { kind: 'error' }; }
}
