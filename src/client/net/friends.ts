// Friends client (M3-E3-S01): same-origin /api/friends*. `off` = no accounts here, `auth` = no session yet.
import { apiUrl } from './magic';

export interface FriendProfile { id: string; handle: string; displayName: string; online?: boolean; inGame?: boolean }
export interface FriendList { handle: string; friends: FriendProfile[]; incoming: FriendProfile[]; outgoing: FriendProfile[]; blocked: FriendProfile[] }
export type FriendsResult = { kind: 'ok'; list: FriendList } | { kind: 'off' | 'auth' | 'error' };

/** The friend list with presence. */
export async function fetchFriends(): Promise<FriendsResult> {
  const url = apiUrl('/api/friends');
  if (!url) return { kind: 'off' };
  try {
    const r = await fetch(url, { credentials: 'same-origin' });
    if (r.status === 503) return { kind: 'off' };
    if (r.status === 401) return { kind: 'auth' };
    return r.ok ? { kind: 'ok', list: await r.json() as FriendList } : { kind: 'error' };
  } catch { return { kind: 'error' }; }
}

/** POSTs an action; returns the HTTP status (0 = unreachable). */
export async function friendAction(action: 'request' | 'accept' | 'remove' | 'block' | 'invite', body: { handle: string } | { userId: string }): Promise<number> {
  const url = apiUrl(`/api/friends/${action}`);
  if (!url) return 0;
  try { return (await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).status; } catch { return 0; }
}
