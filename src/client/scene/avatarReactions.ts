// M4-E1-S04 avatar reactions (design/assets/avatars.md reaction table): which clip + face an avatar plays
// for a host event. The table is data — assets/m1/avatars/reactions.json — and this module only reads it:
// it validates the parsed file and turns an event into the reaction rows to start. Pure: no three.js, no
// DOM, no file access (the caller imports the JSON and passes it in), so the unit test runs it in Node.

/** Events the avatars react to — the offline host's event shapes, typed structurally
 * so the avatar modules need no runtime import from the worker code. */
export type AvatarEvent =
  | { readonly type: 'CardPlayed'; readonly player: number }
  | { readonly type: 'CardsDrawn'; readonly player: number; readonly count: number }
  | { readonly type: 'PlayerEliminated'; readonly player: number }
  | { readonly type: 'MercyCalled'; readonly player: number }
  | { readonly type: 'RoundEnded'; readonly winner: number }
  | { readonly type: string };

/** One clip + face pick of a `choice` row. */
export interface ReactionPick { readonly clip: string; readonly face: string; readonly weight?: number }

/** One row of `reactions` in reactions.json (field docs: the file's `meta.fields`). Either clip + face, or `choice`. */
export interface ReactionRow {
  readonly clip?: string; readonly face?: string;
  readonly choice?: readonly ReactionPick[];
  readonly prop?: string; readonly then?: string;
  readonly hold?: boolean; readonly loop?: boolean; readonly queue?: boolean;
  readonly settleFace?: string; readonly settleAt?: number;
  /**
   * Field overrides for a crowded seat (seat scale below `thresholds.crowdedScaleBelow`): the avatar is smaller
   * there, so the table is further away in its own units and needs a longer-reaching clip. What it does not name
   * stays the row's own.
   */
  readonly crowded?: { readonly clip?: string; readonly face?: string };
}

/** One row of `clips` in reactions.json. */
export interface ClipInfo { readonly seconds: number; readonly loop: boolean; readonly rootMotion?: boolean; readonly startsOn?: string; readonly endsOn?: string }

/** The parsed, validated reactions.json. */
export interface ReactionTable {
  /** Draw counts: `count >= bigDraw` → big_draw_received, `count >= drawPile` → draw_card_pile, else draw_card. */
  /** `crowdedScaleBelow`: a seat whose scale (layout.ts `seatAnchors`) is below it takes a row's `crowded` overrides; absent = no seat is crowded. */
  readonly thresholds: { readonly drawPile: number; readonly bigDraw: number; readonly crowdedScaleBelow?: number };
  readonly reactions: Readonly<Record<string, ReactionRow>>;
  /** Speech bursts / VFX a reaction may name (HUD/VFX territory: surfaced as data, not drawn by the avatar layer). */
  readonly props: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  /** Manual emote names; each has a reaction `emote_<name>`. */
  readonly emotes: readonly string[];
  /** Looping idle clips; the first is the default. */
  readonly idles: readonly string[];
  readonly clips: Readonly<Record<string, ClipInfo>>;
}

/** A reaction ready to start on one avatar. */
export interface Reaction {
  /** Engine player index the reaction is for. */
  readonly player: number;
  /** The reactions.json key it came from. */
  readonly key: string;
  readonly clip: string; readonly face: string;
  /** Clamp on the last frame: the avatar stays there (an eliminated avatar ignores later reactions). */
  readonly hold: boolean;
  /** Loop until replaced. */
  readonly loop: boolean;
  /** Start when the one-shot now playing on the avatar ends, instead of cutting it. */
  readonly queue: boolean;
  /** Reaction key to start when this clip ends. */
  readonly then?: string;
  /** Key into `ReactionTable.props`. */
  readonly prop?: string;
  /** Face to switch to `settleAt` seconds into the clip. */
  readonly settleFace?: string; readonly settleAt?: number;
}

/** What `reactionsFor` may need beyond the event itself. */
export interface ReactionContext {
  /** Players at the table; without it RoundEnded only moves the winner. */
  readonly players?: number;
  /** True for a player who is out of the round (eliminated players do not clap or sulk). */
  readonly isOut?: (player: number) => boolean;
  /** Cosmetic RNG in [0, 1) for `choice` rows — never the rules RNG. Default: always the first pick. */
  readonly rng?: () => number;
  /** Seat scale of a player's avatar (layout.ts `seatAnchors`), for `crowded` rows. Default: 1 for everyone. */
  readonly scaleOf?: (player: number) => number;
}

/** Every reactions.json key the event mapping below (and the layer's chaining) reads; the unit test checks the shipped file has them all. */
export const EVENT_REACTION_KEYS = ['play_card', 'draw_card', 'draw_card_pile', 'big_draw_received', 'mercy_eliminated', 'slump', 'mercy_call', 'win', 'lose'] as const;

type Dict = Record<string, unknown>;
const isDict = (x: unknown): x is Dict => typeof x === 'object' && x !== null && !Array.isArray(x);

/**
 * Validates a parsed reactions.json and returns it typed. Throws on anything the layer could not play:
 * a missing section, a reaction (or its `crowded` override) naming a clip that is not in `clips`, a `then` or `prop` that does not
 * exist, an empty `choice`, an idle that is not a loop, an emote without its `emote_<name>` row, or
 * thresholds that are not `0 < drawPile < bigDraw` (no silent fallback: a broken asset must be seen).
 */
export function loadReactions(raw: unknown): ReactionTable {
  const fail = (msg: string): never => { throw new Error(`reactions.json: ${msg}`); };
  if (!isDict(raw)) return fail('not an object');
  const { thresholds, reactions, props, emotes, idles, clips } = raw;
  if (!isDict(thresholds) || !isDict(reactions) || !isDict(props) || !isDict(clips) || !Array.isArray(emotes) || !Array.isArray(idles)) return fail('a section is missing (thresholds, reactions, props, emotes, idles, clips)');
  const { drawPile, bigDraw } = thresholds;
  if (thresholds['crowdedScaleBelow'] !== undefined && typeof thresholds['crowdedScaleBelow'] !== 'number') fail('thresholds.crowdedScaleBelow is not a number');
  if (typeof drawPile !== 'number' || typeof bigDraw !== 'number' || !(drawPile > 0 && drawPile < bigDraw)) fail(`thresholds must be 0 < drawPile < bigDraw, got ${String(drawPile)} / ${String(bigDraw)}`);
  const clip = (name: unknown, at: string): void => { if (typeof name !== 'string' || !isDict(clips[name])) fail(`${at}: clip ${String(name)} is not in clips`); };
  for (const [key, row] of Object.entries(reactions)) {
    if (!isDict(row)) return fail(`reactions.${key} is not an object`);
    const picks = row['choice'] === undefined ? [row] : row['choice'];
    if (!Array.isArray(picks) || picks.length === 0) return fail(`reactions.${key}.choice is empty`);
    for (const p of picks as unknown[]) {
      if (!isDict(p)) return fail(`reactions.${key}: a pick is not an object`);
      clip(p['clip'], `reactions.${key}`);
      if (typeof p['face'] !== 'string') fail(`reactions.${key}: face missing`);
    }
    if (row['crowded'] !== undefined) {
      if (!isDict(row['crowded'])) return fail(`reactions.${key}.crowded is not an object`);
      if (row['crowded']['clip'] !== undefined) clip(row['crowded']['clip'], `reactions.${key}.crowded`);
    }
    if (row['then'] !== undefined && !isDict(reactions[row['then'] as string])) fail(`reactions.${key}.then: ${String(row['then'])} is not a reaction`);
    if (row['prop'] !== undefined && !isDict(props[row['prop'] as string])) fail(`reactions.${key}.prop: ${String(row['prop'])} is not in props`);
  }
  if (idles.length === 0) fail('idles is empty');
  for (const name of idles as unknown[]) {
    clip(name, 'idles');
    if ((clips[name as string] as Dict)['loop'] !== true) fail(`idles: ${String(name)} is not a loop`);
  }
  for (const e of emotes as unknown[]) if (!isDict(reactions[`emote_${String(e)}`])) fail(`emotes: emote_${String(e)} is not a reaction`);
  return raw as unknown as ReactionTable;
}

/** Every clip name a reaction (its `crowded` override included) or an idle can play, each once: what the layer registers on a mixer. */
export function usedClips(table: ReactionTable): string[] {
  const names = new Set<string>(table.idles);
  for (const row of Object.values(table.reactions)) {
    for (const p of row.choice ?? [row]) names.add(p.clip!);
    if (row.crowded?.clip !== undefined) names.add(row.crowded.clip);
  }
  return [...names];
}

/**
 * The reaction `key` of the table for `player`, or null when the table has no such key. A `choice` row
 * picks one clip + face by weight with `rng` (default: the first pick). `scale` is the avatar's seat scale
 * (default 1): below `thresholds.crowdedScaleBelow` the row's `crowded` overrides apply. A `then` row must be
 * resolved with the same scale, so a chained pair (collapse → slump) switches together.
 */
export function resolveReaction(table: ReactionTable, key: string, player: number, rng: () => number = () => 0, scale = 1): Reaction | null {
  const row = Object.hasOwn(table.reactions, key) ? table.reactions[key] : undefined;
  if (!row) return null;
  let pick: { readonly clip?: string; readonly face?: string } = row;
  if (row.choice) {
    const total = row.choice.reduce((s, c) => s + (c.weight ?? 1), 0);
    let x = rng() * total;
    pick = row.choice[row.choice.length - 1]!;
    for (const c of row.choice) { x -= c.weight ?? 1; if (x < 0) { pick = c; break; } }
  }
  const line = table.thresholds.crowdedScaleBelow;
  if (row.crowded && line !== undefined && scale < line) pick = { ...pick, ...row.crowded };
  return {
    player, key, clip: pick.clip!, face: pick.face!, hold: row.hold === true, loop: row.loop === true, queue: row.queue === true,
    ...(row.then !== undefined && { then: row.then }), ...(row.prop !== undefined && { prop: row.prop }),
    ...(row.settleFace !== undefined && row.settleAt !== undefined && { settleFace: row.settleFace, settleAt: row.settleAt }),
  };
}

const num = (e: AvatarEvent, field: string): number | undefined => {
  const v = (e as unknown as Dict)[field];
  return typeof v === 'number' ? v : undefined;
};

/**
 * Every reaction one host event starts, in order (the event's own player first). CardPlayed → play_card;
 * CardsDrawn → draw_card / draw_card_pile / big_draw_received by the table's thresholds; PlayerEliminated →
 * mercy_eliminated (the `crowded` clip on a seat `ctx.scaleOf` reports as small); MercyCalled → mercy_call; RoundEnded → win for the winner and, when `ctx.players` is
 * given, lose (a clap-or-sulk pick by `ctx.rng`) for every other player who is not out. Any other event,
 * or one without its player, gives [].
 */
export function reactionsFor(table: ReactionTable, e: AvatarEvent, ctx: ReactionContext = {}): Reaction[] {
  const one = (key: string, player: number | undefined): Reaction[] => {
    const r = player === undefined ? null : resolveReaction(table, key, player, ctx.rng, ctx.scaleOf?.(player));
    return r ? [r] : [];
  };
  switch (e.type) {
    case 'CardPlayed': return one('play_card', num(e, 'player'));
    case 'CardsDrawn': {
      const count = num(e, 'count') ?? 0, t = table.thresholds;
      return one(count >= t.bigDraw ? 'big_draw_received' : count >= t.drawPile ? 'draw_card_pile' : 'draw_card', num(e, 'player'));
    }
    case 'PlayerEliminated': return one('mercy_eliminated', num(e, 'player'));
    case 'MercyCalled': return one('mercy_call', num(e, 'player'));
    case 'RoundEnded': {
      const winner = num(e, 'winner'), out = one('win', winner);
      if (winner !== undefined) for (let p = 0; p < (ctx.players ?? 0); p++) if (p !== winner && !ctx.isOut?.(p)) out.push(...one('lose', p));
      return out;
    }
    default: return [];
  }
}

/** The event's own reaction (the first of `reactionsFor`), or null when the event moves no avatar. */
export function reactionFor(table: ReactionTable, e: AvatarEvent, ctx: ReactionContext = {}): Reaction | null {
  return reactionsFor(table, e, ctx)[0] ?? null;
}

/**
 * A small deterministic cosmetic RNG in [0, 1) (mulberry32). `stream` gives each avatar its own sequence
 * from one seed, so one avatar's picks never depend on how often another one drew.
 */
export function seededRng(seed: number, stream = 0): () => number {
  let s = (seed ^ Math.imul(stream + 1, 0x9e3779b1)) | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
