// Wire protocol v1 (ADR-010: JSON; ADR-002: plain ws). Arch §4 message schema, §3 input validation.
// Every inbound message is parsed here and rejected on failure; legality is the server's job (legalActions).
import { z } from 'zod';
import { KNOBS, RULES_VERSION, legalActions, validateConfig, type Action, type standings, type CardId, type GameEvent, type GameState, type RoomConfig } from '@numerouno/rules';

/** Bumped on any breaking wire change; every message carries it as `v`. */
export const PROTOCOL_VERSION = 1;
/** The rules version this protocol build speaks; the server announces it in `welcome`. */
export const PROTOCOL_RULES_VERSION = RULES_VERSION;
/** The wire protocol's rules version, as a type. */
export type ProtocolRulesVersion = typeof RULES_VERSION;

/** Largest inbound client frame, in UTF-16 code units (a `create` with a full custom config is < 2 KB). */
export const MAX_CLIENT_MESSAGE_CHARS = 8192;
/** Room-code alphabet: A–Z and 2–9 without the look-alikes 0/O and 1/I (arch §4). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;
// ponytail: a fixed card-id ceiling, far above any legal deck; derive from CARD_TYPES × 12 if Custom decks grow past it.
export const MAX_CARD_ID = 1023;
/** Most events in one `events` batch; a larger backlog is sent as a fresh snapshot instead. */
export const MAX_EVENTS_PER_BATCH = 256;
export const MAX_NAME_LENGTH = 24;
/** Emote chips are indexes into the client's table (~12 chips, PRD §5). */
export const MAX_EMOTE_ID = 15;

const seat = z.int().min(0).max(KNOBS.players.max - 1);
const cardId = z.int().min(0).max(MAX_CARD_ID);
const cards = z.array(cardId).max(MAX_CARD_ID + 1).readonly();
const color = z.enum(['red', 'yellow', 'green', 'blue']);
const count = z.int().min(0).max(100_000);
const roomCode = z.string().regex(new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`));
/** Display name: 1–24 chars, no control/format characters. */
const name = z.string().regex(new RegExp(`^[^\\p{C}]{1,${MAX_NAME_LENGTH}}$`, 'u'));
/** Resume token: 128 random bits, base64url without padding (arch §4). */
const resumeToken = z.string().regex(/^[A-Za-z0-9_-]{22}$/);
const mode = z.enum(KNOBS.mode.values);
const botLevel = z.enum(['santai', 'lihai', 'kejam']);

/** RoomConfig validated by the rules engine itself — one truth for AC-14 (arch §2). */
export const roomConfigSchema = z.unknown().transform((v, ctx): RoomConfig => {
  try { return validateConfig(v); } catch (e) {
    ctx.addIssue({ code: 'custom', message: (e as Error).message });
    return z.NEVER;
  }
});

/** Mirrors rules `Action`; the server must still check `player === sender's seat`. */
export const actionSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('play'), player: seat, card: cardId, color: color.optional(), top: cardId.optional(), target: seat.optional(), discard: color.optional(), coin: z.literal(true).optional() }),
  z.strictObject({ type: z.literal('draw'), player: seat }),
  z.strictObject({ type: z.literal('pass'), player: seat }),
  z.strictObject({ type: z.literal('coin'), player: seat }),
  z.strictObject({ type: z.literal('chooseColor'), player: seat, color }),
  z.strictObject({ type: z.literal('call'), player: seat }),
  z.strictObject({ type: z.literal('catch'), player: seat }),
  // Host-only (timers); never in `legal`, and the server rejects them as intents (not in `legalActions`).
  z.strictObject({ type: z.literal('forfeit'), player: seat }),
  z.strictObject({ type: z.literal('closeCatch'), player: seat }),
]);

/** Most legal actions in one view (a full hand of wilds × colors × targets stays far below). */
export const MAX_LEGAL_ACTIONS = 4096;

/**
 * Rules `GameEvent` as it goes on the wire (ADR-004): `CardsDrawn` always has `count`; `cards` only for the drawer.
 * Every other event is public as-is.
 */
export const gameEventSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('RoundStarted'), firstPlayer: seat, top: cardId }),
  z.strictObject({ type: z.literal('CardPlayed'), player: seat, card: cardId, color: color.optional() }),
  z.strictObject({ type: z.literal('CardsDiscarded'), player: seat, cards }),
  z.strictObject({ type: z.literal('HandsSwapped'), a: seat, b: seat }),
  z.strictObject({ type: z.literal('HandsRotated'), direction: z.union([z.literal(1), z.literal(-1)]) }),
  z.strictObject({ type: z.literal('HandsShuffled'), player: seat }),
  z.strictObject({ type: z.literal('ColorChosen'), player: seat, color }),
  z.strictObject({ type: z.literal('CardsDrawn'), player: seat, count, cards: cards.optional() }),
  z.strictObject({ type: z.literal('StackGrew'), total: count }),
  z.strictObject({ type: z.literal('StackResolved'), player: seat, total: count }),
  z.strictObject({ type: z.literal('TurnChanged'), player: seat }),
  z.strictObject({ type: z.literal('PlayerEliminated'), player: seat }),
  z.strictObject({ type: z.literal('MercyCalled'), player: seat }),
  z.strictObject({ type: z.literal('CallCaught'), by: seat, offender: seat }),
  z.strictObject({ type: z.literal('CoinUsed'), player: seat, side: z.enum(['mercy', 'noMercy']) }),
  z.strictObject({ type: z.literal('DeckReshuffled'), count }),
  z.strictObject({ type: z.literal('RoundEnded'), winner: seat }),
]);

/**
 * One viewer's redacted round state (ADR-004, arch §3). Never carries an opponent's card, the draw pile, the
 * discard pile under its top (it holds swap overflow and Mercy-coin hands), out-of-play hands, or the RNG.
 * `seat: null` is a spectator: no hand, no legal actions. Card faces: `buildDeck(config)[id]` (ids are canonical).
 */
export const playerViewSchema = z.strictObject({
  seat: seat.nullable(),
  seq: count,
  phase: z.enum(['playing', 'roundOver']),
  config: roomConfigSchema,
  current: seat,
  direction: z.union([z.literal(1), z.literal(-1)]),
  activeColor: color.nullable(),
  pendingDraw: z.strictObject({ total: count, lastValue: count }).nullable(),
  catchWindow: z.strictObject({ offender: seat }).nullable(),
  /** Public: who must answer a blocking choice (Color Roulette victim names the color). */
  pendingChoice: z.strictObject({ kind: z.literal('rouletteColor'), player: seat }).nullable(),
  winner: seat.nullable(),
  /** Per seat, public facts only. */
  players: z.array(z.strictObject({ count, eliminated: z.boolean(), called: z.boolean() })).max(KNOBS.players.max).readonly(),
  /** Coin sides are declared openly at game start (GDD §3.1 Coins). */
  coins: z.array(z.enum(['mercy', 'noMercy']).nullable()).max(KNOBS.players.max).readonly(),
  /** Your hand; empty for a spectator. */
  hand: cards,
  /** The card you drew this turn and may now play; null unless it is yours. */
  drawn: cardId.nullable(),
  discardTop: cardId,
  discardCount: count,
  drawCount: count,
  /** Your legal actions now (rules `legalActions`); the server still validates every intent. */
  legal: z.array(actionSchema).max(MAX_LEGAL_ACTIONS).readonly(),
});
export type PlayerView = z.infer<typeof playerViewSchema>;
export type WireEvent = z.infer<typeof gameEventSchema>;
/** A seat, or a spectator (sees no hand). */
export type Viewer = number | 'spectator';

/** Derives `viewer`'s redacted view from the full state (ADR-004). Pure; the server calls it per connection. */
export function viewFor(state: GameState, viewer: Viewer): PlayerView {
  const me = viewer === 'spectator' ? null : viewer;
  if (me !== null && !state.players[me]) throw new RangeError(`viewer ${me}`);
  return {
    seat: me, seq: state.seq, phase: state.phase, config: state.config,
    current: state.current, direction: state.direction, activeColor: state.activeColor,
    pendingDraw: state.pendingDraw && { total: state.pendingDraw.total, lastValue: state.pendingDraw.lastValue },
    catchWindow: state.catchWindow && { offender: state.catchWindow.offender },
    pendingChoice: state.pendingChoice && { kind: state.pendingChoice.kind, player: state.pendingChoice.player },
    winner: state.winner,
    players: state.players.map(p => ({ count: p.hand.length, eliminated: p.eliminated, called: p.called })),
    coins: [...state.coins],
    hand: me === null ? [] : [...state.players[me]!.hand],
    drawn: me !== null && state.current === me ? state.drawn : null,
    discardTop: state.discardPile.at(-1)!,
    discardCount: state.discardPile.length,
    drawCount: state.drawPile.length,
    legal: me === null ? [] : legalActions(state, me),
  };
}

/** Redacts one rules event for `viewer`: a `CardsDrawn` keeps its card ids only for the drawer (ADR-004). */
export function redactEvent(e: GameEvent, viewer: Viewer): WireEvent {
  if (e.type !== 'CardsDrawn') return e;
  return e.player === viewer ? { type: 'CardsDrawn', player: e.player, count: e.cards.length, cards: [...e.cards] } : { type: 'CardsDrawn', player: e.player, count: e.cards.length };
}

/** `redactEvent` over a batch. */
export const redactEvents = (events: readonly GameEvent[], viewer: Viewer): WireEvent[] => events.map(e => redactEvent(e, viewer));

const v = z.literal(PROTOCOL_VERSION);
const msg = <T extends string, S extends z.ZodRawShape>(type: T, shape: S) => z.strictObject({ v, type: z.literal(type), ...shape });

/** Client → server. `id` on `intent` is a client counter echoed by `ack`/`error`. */
export const clientMessageSchema = z.discriminatedUnion('type', [
  // ponytail: `auth` is an opaque bearer string until ADR-009 (M3-E1) defines the JWT.
  msg('hello', { name, auth: z.string().min(1).max(2048).optional() }),
  msg('resume', { token: resumeToken, lastSeq: count }),
  msg('create', { config: roomConfigSchema, private: z.boolean() }),
  msg('join', { code: roomCode }),
  msg('leave', {}),
  msg('queue', { mode }),
  msg('start', {}),
  msg('kick', { seat }),
  msg('transfer', { seat }),
  msg('addBot', { level: botLevel }),
  msg('setPrivate', { private: z.boolean() }),
  msg('ready', {}),
  msg('intent', { id: count, action: actionSchema }),
  msg('emote', { emote: z.int().min(0).max(MAX_EMOTE_ID) }),
  msg('ping', { t: z.number().finite() }),
]);

/** A final place per seat (rules `standings`, GDD §4.3). */
const placeRow = z.strictObject({ player: seat, place: z.int().min(1).max(KNOBS.players.max) });
/** `reconnecting`: socket lost, seat held for the room's `disconnectGraceSec` (badge). */
const seatInfo = z.strictObject({ name, bot: z.boolean(), connected: z.boolean(), reconnecting: z.boolean(), ready: z.boolean() });
export const ERROR_CODES = ['badMessage', 'badVersion', 'rateLimited', 'roomNotFound', 'roomFull', 'notHost', 'illegalAction', 'resumeExpired', 'internal',
  // Room layer (M2-E2-S02).
  'notInRoom', 'roomStarted', 'kicked', 'invalidRequest', 'notImplemented',
  // Ranked queue needs a session (M3-E2-S02, ADR-009).
  'sessionRequired'] as const;

/** Server → client. */
export const serverMessageSchema = z.discriminatedUnion('type', [
  msg('welcome', { rulesVersion: z.int() }),
  msg('joined', { code: roomCode, seat, resumeToken }),
  msg('roomUpdate', { code: roomCode, host: seat, private: z.boolean(), started: z.boolean(), config: roomConfigSchema, seats: z.array(seatInfo.nullable()).max(KNOBS.players.max).readonly() }),
  msg('ack', { id: count }),
  msg('events', { seq: count, events: z.array(gameEventSchema).max(MAX_EVENTS_PER_BATCH).readonly() }),
  /**
   * `deadlines` (online only): server clock `now` and epoch-ms ends of the current seat's turn timer and the open catch
   * window (null = none running; bots and left seats have no turn timer). Clients render `end - now` against their clock.
   */
  msg('snapshot', { view: playerViewSchema, deadlines: z.strictObject({ now: z.number().finite(), turn: z.number().finite().nullable(), catch: z.number().finite().nullable() }).optional() }),
  /**
   * After the `events` batch holding `RoundEnded`: the winner's round score, match totals per seat after this round,
   * the match target, and — when the target was reached — the match winner and final standings (else null).
   */
  msg('roundEnd', {
    winner: seat, score: count, totals: z.array(count).max(KNOBS.players.max).readonly(), target: count,
    matchWinner: seat.nullable(), standings: z.array(placeRow).max(KNOBS.players.max).readonly().nullable(),
  }),
  /** `seat: null` = a spectator, named by `name` (spectators have no seat). */
  msg('emote', { seat: seat.nullable(), name: name.optional(), emote: z.int().min(0).max(MAX_EMOTE_ID) }),
  /**
   * Quick-match queue state (M2-E4-S01), sent on every queue change. `position` is 1-based; `backfillAt` is the epoch-ms
   * server time when bots fill the head's table. `mode: null` (position 0) = no longer queued. A formed room arrives as
   * the usual `joined` + `roomUpdate` + `snapshot`, with no final `queueStatus`.
   */
  msg('queueStatus', { mode: mode.nullable(), position: count, size: count, backfillAt: z.number().finite().nullable() }),
  /** A friend invites you to their lobby (M3-E3-S02); `code` joins through the normal `join`. Additive, server → client only. */
  msg('invite', { code: roomCode, from: name }),
  msg('error', { code: z.enum(ERROR_CODES), id: count.optional(), message: z.string().max(200).optional() }),
  msg('pong', { t: z.number().finite() }),
]);

export type ClientMessage = z.infer<typeof clientMessageSchema>;
export type ServerMessage = z.infer<typeof serverMessageSchema>;
/** Why a frame was rejected; the server counts these per connection (arch §3). */
export type ParseFailure = { ok: false; reason: 'tooLarge' | 'json' | 'version' | 'schema'; detail: string };
export type ParseResult<T> = { ok: true; msg: T } | ParseFailure;

function parse<T>(schema: z.ZodType<T>, raw: string, maxChars: number): ParseResult<T> {
  if (raw.length > maxChars) return { ok: false, reason: 'tooLarge', detail: `${raw.length} > ${maxChars}` };
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return { ok: false, reason: 'json', detail: 'invalid JSON' }; }
  if (typeof data !== 'object' || data === null || (data as { v?: unknown }).v !== PROTOCOL_VERSION) {
    return { ok: false, reason: 'version', detail: `expected v=${PROTOCOL_VERSION}` };
  }
  const r = schema.safeParse(data);
  return r.success ? { ok: true, msg: r.data } : { ok: false, reason: 'schema', detail: z.prettifyError(r.error).slice(0, 500) };
}

/** Parses one untrusted client frame. Never throws. */
export const parseClientMessage = (raw: string): ParseResult<ClientMessage> => parse(clientMessageSchema, raw, MAX_CLIENT_MESSAGE_CHARS);
/** Parses one server frame on the client. Never throws; no size cap (snapshots are server-trusted). */
export const parseServerMessage = (raw: string): ParseResult<ServerMessage> => parse(serverMessageSchema, raw, Infinity);
/** Serializes a message for the wire (JSON v1, ADR-010). */
export const encodeClientMessage = (m: ClientMessage): string => JSON.stringify(m);
export const encodeServerMessage = (m: ServerMessage): string => JSON.stringify(m);

// Compile-time drift guard: the wire schemas must stay equal to the rules types (`pnpm --filter @numerouno/protocol build`).
type Equal<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const actionsMatch: Equal<z.infer<typeof actionSchema>, Action> = true;
type DrawnWire = { readonly type: 'CardsDrawn'; readonly player: number; readonly count: number; readonly cards?: readonly CardId[] };
const eventsMatch: Equal<WireEvent, Exclude<GameEvent, { type: 'CardsDrawn' }> | DrawnWire> = true;
const placesMatch: Equal<z.infer<typeof placeRow>, ReturnType<typeof standings>[number]> = true;
void actionsMatch; void eventsMatch; void placesMatch;
export * from './avatar';
