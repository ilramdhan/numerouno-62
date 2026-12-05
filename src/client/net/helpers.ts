// M2-E5-S01 pure lobby helpers (no DOM, no socket): room-code cleanup/validation, invite URL, WS URL choice.
import { MAX_NAME_LENGTH, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@numerouno/protocol';

const CODE_RE = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`);
/** True for a complete room code (protocol alphabet: no 0/O/1/I). */
export const isValidCode = (s: string): boolean => CODE_RE.test(s);

/**
 * Paste-friendly cleanup: takes a bare code or an invite link (`/r/CODE`, `?room=CODE`), uppercases, drops characters
 * outside the alphabet (spaces, dashes, look-alikes) and caps the length.
 */
export function normalizeCode(raw: string): string {
  const m = /(?:\/r\/|[?&]room=)([A-Za-z0-9]+)/.exec(raw);
  return (m?.[1] ?? raw).toUpperCase().split('').filter(c => ROOM_CODE_ALPHABET.includes(c)).join('').slice(0, ROOM_CODE_LENGTH);
}

/** Trimmed nickname if it fits the protocol (1..MAX_NAME_LENGTH, no control characters), else null. */
export function cleanNick(raw: string): string | null {
  const s = raw.trim();
  return s.length >= 1 && s.length <= MAX_NAME_LENGTH && !/\p{C}/u.test(s) ? s : null;
}

/** The server's HTTP base for a WS URL (`ws://h:8080` -> `http://h:8080`): `/r/{code}` lives there and redirects to the client. */
export function inviteUrl(wsUrl: string, code: string): string {
  const u = new URL(wsUrl);
  u.protocol = u.protocol === 'wss:' ? 'https:' : 'http:';
  return `${u.origin}/r/${code}`;
}

/** WS URL: `?ws=` override (ws/wss only), else the build-time VITE_WS_URL, else localhost:8080. */
export function resolveWsUrl(search: string, env?: string): string {
  const q = new URLSearchParams(search).get('ws');
  return q && /^wss?:\/\//.test(q) ? q : env || 'ws://localhost:8080';
}
