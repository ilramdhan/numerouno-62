// M4-E5-S01 account data client: same-origin GET /api/account/export (JSON download) and POST /api/account/delete.
import { apiUrl } from './magic';

/** Fetches the user's data as a JSON string; null on any failure (no accounts, no session, offline). */
export async function exportAccount(): Promise<string | null> {
  const url = apiUrl('/api/account/export');
  if (!url) return null;
  try {
    const r = await fetch(url, { credentials: 'same-origin' });
    if (r.ok) return await r.text();
    await r.body?.cancel();
    return null;
  } catch { return null; }
}

/** Erases the account; true when the server did it (it also clears the session cookie). */
export async function deleteAccount(): Promise<boolean> {
  const url = apiUrl('/api/account/delete');
  if (!url) return false;
  try {
    const r = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ confirm: true }) });
    await r.body?.cancel();
    return r.ok;
  } catch { return false; }
}
