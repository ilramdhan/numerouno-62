// Wire protocol v1 (ADR-010: JSON; ADR-002: plain ws). Arch §4 message schema, §3 input validation.
// Every inbound message is parsed here and rejected on failure; legality is the server's job (legalActions).
import { z } from 'zod';
import { KNOBS, RULES_VERSION, validateConfig, type Action, type GameEvent, type RoomConfig } from '@numerouno/rules';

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
  z.strictObject({ type: z.literal('call'), player: seat }),
  z.strictObject({ type: z.literal('catch'), player: seat }),
]);

// ponytail: mirrors rules `GameEvent` unredacted; M2-E1-S02 (ADR-004) replaces CardsDrawn with a count-only variant for opponents.
export const gameEventSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('RoundStarted'), firstPlayer: seat, top: cardId }),
  z.strictObject({ type: z.literal('CardPlayed'), player: seat, card: cardId, color: color.optional() }),
  z.strictObject({ type: z.literal('CardsDiscarded'), player: seat, cards }),
  z.strictObject({ type: z.literal('HandsSwapped'), a: seat, b: seat }),
  z.strictObject({ type: z.literal('HandsRotated'), direction: z.union([z.literal(1), z.literal(-1)]) }),
  z.strictObject({ type: z.literal('CardsDrawn'), player: seat, cards }),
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

// ponytail: placeholder until M2-E1-S02 owns PlayerView (ADR-004); only your own seat and hand for now.
export const playerViewSchema = z.strictObject({ seat: seat.nullable(), hand: cards, seq: count });
export type PlayerView = z.infer<typeof playerViewSchema>;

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

const seatInfo = z.strictObject({ name, bot: z.boolean(), connected: z.boolean(), ready: z.boolean() });
export const ERROR_CODES = ['badMessage', 'badVersion', 'rateLimited', 'roomNotFound', 'roomFull', 'notHost', 'illegalAction', 'resumeExpired', 'internal'] as const;

/** Server → client. */
export const serverMessageSchema = z.discriminatedUnion('type', [
  msg('welcome', { rulesVersion: z.int() }),
  msg('joined', { code: roomCode, seat, resumeToken }),
  msg('roomUpdate', { code: roomCode, host: seat, private: z.boolean(), started: z.boolean(), config: roomConfigSchema, seats: z.array(seatInfo.nullable()).max(KNOBS.players.max).readonly() }),
  msg('ack', { id: count }),
  msg('events', { seq: count, events: z.array(gameEventSchema).max(MAX_EVENTS_PER_BATCH).readonly() }),
  msg('snapshot', { view: playerViewSchema }),
  msg('emote', { seat, emote: z.int().min(0).max(MAX_EMOTE_ID) }),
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
const eventsMatch: Equal<z.infer<typeof gameEventSchema>, GameEvent> = true;
void actionsMatch; void eventsMatch;
