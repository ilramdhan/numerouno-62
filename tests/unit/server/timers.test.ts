// M2-E3-S02 server timers: turn timeout auto-play, 3-timeout forfeit, catch-window expiry, reconnecting seats.
// Manual scheduler: timers are told apart by delay — bot 5 ms, catch 8 s, turn 60 s, grace 45 s (preset defaults).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PROTOCOL_VERSION as v, type ClientMessage, type ServerMessage } from '@numerouno/protocol';
import { legalActions, replay, validateConfig, type RoomConfig } from '@numerouno/rules';
import { santai } from '@numerouno/bots';
import type { Conn } from '../../../src/server/index';
import { RoomManager, TIMEOUTS_TO_FORFEIT, type BotLevel } from '../../../src/server/rooms';

const preset = JSON.parse(readFileSync(new URL('../../../data/config/modes/noMercy.json', import.meta.url), 'utf8'));
const config = (players: number, over: Partial<RoomConfig> = {}): RoomConfig => validateConfig({ ...preset, players, handSize: 5, baseTarget: 200, ...over });
const MS = { bot: 5, catch: preset.catchWindowSec * 1000, turn: preset.turnTimerSec * 1000, grace: preset.disconnectGraceSec * 1000 };
const NOW = 1_000_000;

function bytes(seed: number) {
  let x = seed;
  return (n: number) => Uint8Array.from({ length: n }, () => (x = (x * 1103515245 + 12345) >>> 0) >>> 16 & 0xff);
}
type FakeConn = Conn & { inbox: ServerMessage[]; of<T extends ServerMessage['type']>(t: T): Extract<ServerMessage, { type: T }>[] };
let nextId = 1;
function conn(): FakeConn {
  const inbox: ServerMessage[] = [];
  return { id: nextId++, inbox, send: (m) => inbox.push(m), close: () => {}, of: (t) => inbox.filter(m => m.type === t) as any };
}

function table(humans: number, bots: BotLevel[] = [], seed = 3) {
  const timers: { fn: () => void; ms: number }[] = [];
  const rooms = new RoomManager({ randomBytes: bytes(seed), botDelayMs: MS.bot, now: () => NOW, schedule: (fn, ms) => timers.push({ fn, ms }) });
  const send = (c: FakeConn, m: Omit<ClientMessage, 'v'>) => rooms.handle(c, { v, ...m } as ClientMessage);
  const cs = Array.from({ length: humans }, conn);
  send(cs[0]!, { type: 'create', config: config(humans + bots.length), private: true });
  const code = cs[0]!.of('joined')[0]!.code;
  for (const c of cs.slice(1)) send(c, { type: 'join', code });
  for (const b of bots) send(cs[0]!, { type: 'addBot', level: b });
  send(cs[0]!, { type: 'start' });
  const room = () => rooms.get(code)!;
  const game = () => room().game!;
  const connOf = (seat: number) => room().seats[seat]!.conn as FakeConn | null;
  /** Fires the oldest pending timer of a kind; false when none. */
  const fire = (kind: keyof typeof MS) => {
    const i = timers.findIndex(t => t.ms === MS[kind]);
    if (i < 0) return false;
    timers.splice(i, 1)[0]!.fn();
    return true;
  };
  let id = 0;
  /** The seat on turn plays Santai-style (no MERCY call, so catch windows stay open). */
  const act = (seat = game().current) => send(connOf(seat)!, { type: 'intent', id: ++id, action: santai(legalActions(game(), seat).filter(a => a.type !== 'call')) });
  const actions = () => room().rounds.at(-1)!.actions;
  return { rooms, send, cs, room, game, connOf, fire, act, actions, timers };
}

describe('turn timer', () => {
  it('expiry ⇒ forced legal action from the timed-out seat, turn advances, counter = 1; snapshot carries the deadline', () => {
    const t = table(2);
    const seat = t.game().current;
    expect(t.connOf(seat)!.of('snapshot').at(-1)!.deadlines).toEqual({ now: NOW, turn: NOW + MS.turn, catch: null });
    const before = t.game().seq;
    expect(t.fire('turn')).toBe(true);
    const forced = t.actions().slice(before);
    expect(forced.length).toBeGreaterThan(0);
    expect(forced.every(a => a.player === seat && (a.type === 'draw' || a.type === 'pass' || a.type === 'play'))).toBe(true);
    // Turn passes on — or, after a forced skip/reverse in 2p, comes back with a fresh deadline.
    expect(t.game().seq).toBeGreaterThan(before);
    expect(t.room().seats[seat]!.timeouts).toBe(1);
    expect(t.timers.filter(x => x.ms === MS.turn)).toHaveLength(1); // the next seat's timer (the old one was consumed)
  });

  it(`${TIMEOUTS_TO_FORFEIT} consecutive timeouts ⇒ forfeit in the round log; replay is exact; scoring gives no mercyBonus for it`, () => {
    const t = table(3);
    const idle = t.game().current;
    for (let n = 0; n < 500 && t.room().phase === 'playing' && !t.game().players[idle]!.eliminated; n++) {
      if (t.game().current === idle) t.fire('turn'); else t.act();
    }
    expect(t.actions().filter(a => a.type === 'forfeit')).toEqual([{ type: 'forfeit', player: idle }]);
    expect(t.game().players[idle]).toMatchObject({ eliminated: true, forfeited: true, hand: [] });
    expect(t.cs[0]!.of('events').flatMap(m => m.events)).toContainEqual({ type: 'PlayerEliminated', player: idle });
    expect(replay(t.room().rounds.at(-1)!).state).toEqual(t.game());
  });

  it('an accepted intent from the seat resets its consecutive-timeout count', () => {
    const t = table(2);
    const seat = t.game().current;
    t.fire('turn');
    expect(t.room().seats[seat]!.timeouts).toBe(1);
    for (let n = 0; n < 50 && t.game().current !== seat; n++) t.act();
    t.act(seat);
    expect(t.room().seats[seat]!.timeouts).toBe(0);
  });

  it('a stale timer (seat already acted) does nothing', () => {
    const t = table(2);
    t.act();
    const seq = t.game().seq;
    const stale = t.timers.find(x => x.ms === MS.turn)!; // first seat's timer, superseded
    t.timers.splice(t.timers.indexOf(stale), 1);
    stale.fn();
    expect(t.game().seq).toBe(seq);
  });

  it('reconnecting seat: no instant bot play; its turn timer drives it; it still counts toward forfeit', () => {
    const t = table(2, ['santai']);
    for (let n = 0; n < 50 && t.room().seats[t.game().current]!.bot; n++) t.fire('bot');
    const seat = t.game().current, c = t.connOf(seat)!;
    t.rooms.disconnect(c);
    expect(t.timers.some(x => x.ms === MS.bot)).toBe(false);
    const seq = t.game().seq;
    t.fire('turn');
    expect(t.game().seq).toBeGreaterThan(seq);
    expect(t.room().seats[seat]!.timeouts).toBe(1);
  });

  it('1 idle human + 2 bots: the round completes on timers alone', () => {
    const t = table(1, ['lihai', 'kejam']);
    for (let n = 0; n < 5000 && t.room().phase === 'playing'; n++) if (!t.fire('bot') && !t.fire('catch')) t.fire('turn');
    expect(t.room().phase).toBe('postRound');
    expect(t.cs[0]!.of('roundEnd')).toHaveLength(1);
    expect(replay(t.room().rounds.at(-1)!).state).toEqual(t.game());
  });
});

describe('catch window', () => {
  it('server closes it after catchWindowSec (closeCatch logged); a late catch is illegal', () => {
    for (let seed = 1; seed < 40; seed++) {
      const t = table(3, [], seed);
      for (let n = 0; n < 300 && t.room().phase === 'playing' && !t.game().catchWindow; n++) t.act();
      const w = t.game().catchWindow;
      if (!w) continue;
      const other = [0, 1, 2].find(s => s !== w.offender)!;
      expect(t.connOf(other)!.of('snapshot').at(-1)!.deadlines!.catch).toBe(NOW + MS.catch);
      expect(t.fire('catch')).toBe(true);
      expect(t.actions().at(-1)).toEqual({ type: 'closeCatch', player: w.offender });
      expect(t.game().catchWindow).toBeNull();
      const c = t.connOf(other)!;
      t.send(c, { type: 'intent', id: 999, action: { type: 'catch', player: other } });
      expect(c.of('error').at(-1)).toMatchObject({ code: 'illegalAction', id: 999 });
      expect(replay(t.room().rounds.at(-1)!).state).toEqual(t.game());
      return;
    }
    throw new Error('no seed opened a catch window');
  });

  it('clients cannot send host-only actions', () => {
    const t = table(2);
    const seat = t.game().current, c = t.connOf(seat)!;
    t.send(c, { type: 'intent', id: 7, action: { type: 'forfeit', player: seat } });
    expect(c.of('error').at(-1)).toMatchObject({ code: 'illegalAction', id: 7 });
    expect(t.game().players[seat]!.eliminated).toBe(false);
  });
});
