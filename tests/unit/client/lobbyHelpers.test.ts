// M2-E5-S01 lobby helpers: code cleanup/validation, nickname, invite URL, WS URL choice.
import { describe, expect, it } from 'vitest';
import { cleanNick, inviteUrl, isValidCode, normalizeCode, resolveWsUrl } from '../../../src/client/net/helpers';
import id from '../../../data/i18n/id.json';
import { ERROR_CODES } from '../../../src/protocol';

describe('lobby helpers', () => {
  it('normalizes pasted codes and links', () => {
    expect(normalizeCode(' k7m-2qx ')).toBe('K7M2QX');
    expect(normalizeCode('k0o1i2')).toBe('K2'); // look-alikes dropped
    expect(normalizeCode('http://h:8080/r/k7m2qx')).toBe('K7M2QX');
    expect(normalizeCode('https://x/?room=abcdef&z=1')).toBe('ABCDEF');
    expect(normalizeCode('ABCDEFGHJK')).toBe('ABCDEF');
  });
  it('validates codes', () => {
    expect(isValidCode('K7M2QX')).toBe(true);
    for (const bad of ['k7m2qx', 'K7M2Q', 'K7M2QXX', 'K7M2Q0', 'K7M2QI']) expect(isValidCode(bad)).toBe(false);
  });
  it('validates nicknames', () => {
    expect(cleanNick('  Budi ')).toBe('Budi');
    expect(cleanNick('   ')).toBeNull();
    expect(cleanNick('x'.repeat(25))).toBeNull();
    expect(cleanNick('a\u0007b')).toBeNull();
  });
  it('builds the invite on the server base', () => {
    expect(inviteUrl('ws://localhost:8080', 'K7M2QX')).toBe('http://localhost:8080/r/K7M2QX');
    expect(inviteUrl('wss://play.example.id/ws', 'K7M2QX')).toBe('https://play.example.id/r/K7M2QX');
  });
  it('picks the ws url: ?ws= override, env, default', () => {
    expect(resolveWsUrl('?ws=ws://a:1', 'ws://b')).toBe('ws://a:1');
    expect(resolveWsUrl('?ws=javascript:1', 'ws://b')).toBe('ws://b');
    expect(resolveWsUrl('', undefined)).toBe('ws://localhost:8080');
  });
  it('has a message for every server error code', () => {
    for (const c of ERROR_CODES) expect((id as Record<string, string>)[`lobby.err.${c}`], c).toBeTruthy();
  });
});
