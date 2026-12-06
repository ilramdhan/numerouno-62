// M2-E5-S02 online host adapter: the same `FromWorker` stream the offline worker produces, built from server messages, so the
// HUD + animator are shared (AC). Also owns reconnect/resume, the turn countdown, nameplate badges and the round-end panel.
// Server order per action is `events` then `snapshot`: events are buffered and flushed as ONE update when the snapshot lands.
// Value import of rules is `buildDeck` only (card faces for `view.cards`); no game logic runs here.
import { buildDeck, type Action, type CardId, type RoomConfig } from '@numerouno/rules';
import type { PlayerView, ServerMessage, WireEvent } from '@numerouno/protocol';
import type { FromWorker, OfflineEvent, OfflineView } from '../offline/host';
import { t } from '../i18n';
import { loadResume, type Net } from './net';
import { createEmotes, senderKey } from './emotes';
import cuesJson from '../../../data/config/cues.json';
import { loadCueConfig, timerCues, TIMER_IDLE, type TimerCueState } from '../audio/cueSchedule';

const CUES = loadCueConfig(cuesJson);

type Msg<T extends ServerMessage['type']> = Extract<ServerMessage, { type: T }>;
export type Online = {
  /** Feeds one server message (the lobby hands over the first `snapshot` this way; later ones come from `net.on`). */
  handle(m: ServerMessage): void;
  /** Sends one intent with a fresh id. Errors come back through `onMessage` as `{type:'error'}`. */
  intent(a: Action): void;
  /** Sends one emote chip (wire index into data/config/emotes.json). */
  emote(i: number): void;
  stop(): void;
};
/** `onEnd`: the game layer draws the round-end overlay (null = hide it); `onLeave` runs after the leave message instead of a page reload. */
export type OnlineDeps = { onMessage(m: FromWorker): void; idle(): boolean; onEnd?(e: Msg<'roundEnd'> | null): void; onLeave?(): void;
  /** AUDIO-CUES-01: fires a sound cue (timerLow tick, zero sting); the caller owns mute. */
  cue?(name: 'timerLow' | 'catch'): void };
const RECENT = 12; // ponytail: the client keeps only the last 12 discards (server sends top + count); raise if a pile view needs more
const FATAL = new Set(['resumeExpired', 'kicked', 'roomNotFound', 'notInRoom']);

/** Creates the adapter and subscribes to `net`. `ui:false` skips all DOM (unit tests). */
export function createOnline(net: Net, deps: OnlineDeps, opts: { ui?: boolean } = {}): Online {
  let view: PlayerView | undefined, cards: ReturnType<typeof buildDeck> = [], cardsFor: unknown;
  let buf: WireEvent[] = [], pile: CardId[] = [], lastSeq = -1, nextId = 1;
  let room: Msg<'roomUpdate'> | undefined, end: Msg<'roundEnd'> | undefined, endSent = false;
  let dl: { turn: number | null; catch: number | null } = { turn: null, catch: null }, offset = 0;
  let down = false, dead = false, downSince = 0, attempts = 0, retry: ReturnType<typeof setTimeout> | undefined;
  const dbg = { pause: false, state: () => view && { seq: view.seq, me: view.seat, current: view.current, top: view.discardTop, counts: view.players.map(p => p.count), hand: view.hand.length, phase: view.phase }, act: (): void => undefined, drop: () => net.close() };
  const name = (i: number): string => (room?.seats[i]?.name ?? t('hud.seat', { n: i })) + (i === view?.seat ? ` (${t('lobby.you')})` : '');

  // ---- DOM (skipped when ui:false) ----
  const mk = (cls: string, role?: string): HTMLElement => { const e = document.createElement('div'); e.className = cls; e.hidden = true; if (role) e.setAttribute('role', role); document.body.append(e); return e; };
  const ui = opts.ui === false ? null : { banner: mk('online-banner', 'status'), timer: mk('online-timer'), end: mk('online-end', 'dialog') };
  const showBanner = (text: string | null, reload = false): void => {
    if (!ui) return;
    ui.banner.hidden = text === null; ui.banner.textContent = text ?? '';
    if (reload && text) { const b = document.createElement('button'); b.type = 'button'; b.textContent = t('online.reload'); b.onclick = () => location.reload(); ui.banner.append(' ', b); }
  };
  function paintEnd(): void {
    if (!ui || !end || !deps.idle()) return;
    if (deps.onEnd) { if (!endSent) { endSent = true; deps.onEnd(end); } return; }
    const e = end, box = ui.end;
    if (!box.hidden) return;
    box.replaceChildren();
    const h = document.createElement('h2'); h.textContent = t('online.roundEnd', { n: name(e.winner), score: e.score });
    const ul = document.createElement('ul');
    e.totals.forEach((tot, i) => { const li = document.createElement('li'); li.textContent = `${name(i)}: ${tot}`; ul.append(li); });
    const p = document.createElement('p'); p.textContent = e.matchWinner !== null ? t('online.matchWin', { n: name(e.matchWinner) }) : t('online.target', { n: e.target });
    const ready = document.createElement('button'); ready.type = 'button'; ready.textContent = t('lobby.ready');
    ready.onclick = () => { net.send({ type: 'ready' }); ready.disabled = true; ready.textContent = t('lobby.readyDone'); };
    const leave = document.createElement('button'); leave.type = 'button'; leave.textContent = t('lobby.leave');
    leave.onclick = () => { net.send({ type: 'leave' }); try { sessionStorage.removeItem('nu62.resume'); } catch { /* ignore */ } location.reload(); };
    box.append(h, ul, p, ready, leave); box.hidden = false;
  }
  let tcs: TimerCueState = TIMER_IDLE;
  function tick(): void {
    if (!ui) return;
    const end_ = dl.catch ?? dl.turn;
    const left = end_ === null || view?.phase !== 'playing' ? null : Math.max(0, Math.ceil((end_ - (Date.now() + offset)) / 1000));
    ui.timer.hidden = left === null; if (left !== null) ui.timer.textContent = t('online.secs', { n: left });
    // AUDIO-CUES-01: cues come from the server deadline (offset-corrected), so a reconnect re-reads the same deadline and never re-ticks.
    // Never sound-only: the timer and the action buttons carry the same state (data-timer on <body>, styled in hud.css).
    const mine = view?.phase === 'playing' && view.current === view.seat && dl.catch === null;
    const c = timerCues(tcs, mine ? dl.turn === null ? null : dl.turn - offset : null, Date.now(), view?.config.turnTimerSec ?? 60, mine, CUES);
    tcs = c.state;
    if (c.tick) deps.cue?.('timerLow');
    if (c.sting) deps.cue?.('catch'); // one distinct sting at zero (reuses the catch sting; no tick sound)
    const level = !mine || !c.warn ? '' : c.urgent ? 'urgent' : 'warn';
    ui.timer.dataset.timer = level; if (level) document.body.dataset.timer = level; else delete document.body.dataset.timer;
    paintEnd();
    // Reconnecting badge on the opponents' nameplates: plate k = k-th seat that is not mine (seats.ts creates them in that order).
    const plates = document.querySelectorAll('.hud-seat'), me = view?.seat ?? -1;
    let k = 0;
    room?.seats.forEach((s, i) => {
      if (i === me || !s) return;
      const p = plates[k++] as HTMLElement | undefined; if (!p) return;
      if (p.dataset.seat !== String(i)) p.dataset.seat = String(i);
      if (emotes && !p.querySelector('.hud-seat-mute')) { const b = document.createElement('button'); b.type = 'button'; b.className = 'hud-seat-mute'; p.append(b); paintMute(p); }
      let rc = p.querySelector<HTMLElement>('.hud-seat-rc');
      if (!rc) { rc = document.createElement('span'); rc.className = 'hud-seat-rc'; rc.textContent = t('online.reconnecting'); rc.title = rc.textContent; p.append(rc); }
      rc.hidden = !s.reconnecting;
    });
  }
  const emotes = ui ? createEmotes(i => net.send({ type: 'emote', emote: i }), seat => document.querySelector<HTMLElement>(`.hud-seat[data-seat="${seat}"]`)) : null;
  if (ui) document.addEventListener('click', onMuteClick);
  function onMuteClick(e: MouseEvent): void {
    const b = (e.target as HTMLElement).closest<HTMLElement>('.hud-seat-mute'); if (!b) return;
    const k = senderKey({ seat: Number(b.parentElement!.dataset.seat), name: undefined });
    if (!emotes!.muted.delete(k)) emotes!.muted.add(k);
    paintMute(b.parentElement!);
  }
  function paintMute(p: HTMLElement): void {
    const on = emotes!.muted.has(senderKey({ seat: Number(p.dataset.seat), name: undefined })), b = p.querySelector<HTMLElement>('.hud-seat-mute')!;
    b.textContent = on ? t('emote.unmute') : t('emote.mute'); b.setAttribute('aria-pressed', String(on)); p.classList.toggle('muted', on);
  }
  const timerId = ui ? setInterval(tick, 250) : undefined;

  // ---- snapshot -> OfflineView ----
  const names: (string | undefined)[] = []; // one array shared by every view, refilled in place on roomUpdate
  function flush(m: Msg<'snapshot'>): void {
    const v = m.view, prev = view;
    if (m.deadlines) { dl = m.deadlines; offset = m.deadlines.now - Date.now(); }
    if (v.config !== cardsFor && JSON.stringify(v.config) !== JSON.stringify((cardsFor as PlayerView['config'] | undefined))) { cards = buildDeck(v.config as RoomConfig); }
    cardsFor = v.config;
    const evs = buf; buf = [];
    if (v.seq === 0 && v.phase === 'playing' && prev?.seq !== 0 && !evs.some(e => e.type === 'RoundStarted')) evs.unshift({ type: 'RoundStarted', firstPlayer: v.current, top: v.discardTop });
    for (const e of evs) {
      if (e.type === 'RoundStarted') pile = [e.top];
      else if (e.type === 'CardPlayed') pile.push(e.card);
      else if (e.type === 'CardsDiscarded') pile.splice(Math.max(0, pile.length - 1), 0, ...e.cards);
      else if (e.type === 'DeckReshuffled') pile = pile.slice(-1);
    }
    if (pile.at(-1) !== v.discardTop) pile = [v.discardTop]; // seeded from the snapshot (resume, rematch, a gap)
    pile = pile.slice(-Math.min(RECENT, v.discardCount));
    const me = v.seat ?? -1; // a spectator owns no seat: me = -1 puts every seat on the table, none as "you"
    const events = evs.map((e): OfflineEvent => e.type === 'RoundStarted' || e.type === 'HandsRotated' || (e.type === 'HandsSwapped' && (e.a === me || e.b === me))
      ? { ...e, hand: [...v.hand] } as OfflineEvent : e as OfflineEvent);
    const ov = { ...v, me, names, cards, discardPile: [...pile], outOfPlay: [], hand: [...v.hand] } as unknown as OfflineView;
    if (prev?.phase === 'roundOver' && v.phase === 'playing' && ui) { ui.end.hidden = true; end = undefined; endSent = false; deps.onEnd?.(null); }
    view = v; lastSeq = Math.max(lastSeq, v.seq); dbg.act = act;
    deps.onMessage({ type: 'update', view: ov, events });
  }
  function act(): void {
    const l = view?.legal; if (!l) return;
    const a = l.find(x => x.type === 'call') ?? l.find(x => x.type === 'play') ?? l[0];
    if (a) api.intent(a);
  }

  // ---- reconnect (backoff 0.5/1/2/4 s, capped, until the room's grace runs out) ----
  function fatal(): void { dead = true; showBanner(t('online.lost'), true); }
  function schedule(): void {
    if (Date.now() - downSince > (view?.config.disconnectGraceSec ?? 45) * 1000) return fatal();
    retry = setTimeout(function go() {
      if (dbg.pause) { retry = setTimeout(go, 200); return; } // QA door: hold the connection down
      const r = loadResume();
      if (!r) return fatal();
      net.send({ type: 'resume', token: r.token, lastSeq: Math.max(lastSeq, 0) });
    }, Math.min(500 * 2 ** attempts++, 4000));
  }
  function handle(m: ServerMessage): void {
    switch (m.type) {
      case 'events': if (m.seq > lastSeq) { buf.push(...m.events); lastSeq = m.seq; } break;
      case 'snapshot': flush(m); break;
      case 'roundEnd': end = m; endSent = false; break;
      case 'emote': emotes?.show(m); break;
      case 'roomUpdate': room = m; names.splice(0, names.length, ...m.seats.map(s => s?.name)); break;
      case 'joined': if (down) { down = false; attempts = 0; showBanner(null); } break;
      case 'error':
        if (FATAL.has(m.code)) fatal(); else deps.onMessage({ type: 'error', message: m.message ?? m.code });
        break;
      default: break;
    }
  }
  // Deferred: the lobby calls `handle(snapshot)` from inside its own emit, and a Set visits subscribers added mid-iteration.
  let unsub: () => void = () => {};
  void Promise.resolve().then(() => { unsub = net.on(onNet); });
  function onNet(e: Parameters<Parameters<Net['on']>[0]>[0]): void {
    if (e.kind === 'msg') return handle(e.msg);
    if (e.status !== 'closed' || dead) return;
    if (!down) { down = true; downSince = Date.now(); attempts = 0; showBanner(t('online.reconnecting')); }
    schedule();
  }
  const api: Online = {
    handle,
    emote(i) { net.send({ type: 'emote', emote: i }); },
    intent(a) { net.send({ type: 'intent', id: nextId++, action: a }); },
    stop() { unsub(); clearInterval(timerId); clearTimeout(retry); emotes?.stop(); if (ui) document.removeEventListener('click', onMuteClick); if (ui) Object.values(ui).forEach(e => e.remove()); },
  };
  if (ui) Object.assign(window, { onlineDebug: dbg });
  return api;
}
