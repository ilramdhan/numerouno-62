// M1-E4-S02 card face atlas (design/assets/cards.md §1–§5): cell mapping + procedural face art.
// The mapping is pure math (tests/unit/client/cardAtlas.test.ts runs it in Node); `drawAtlas`
// paints every face onto a 2D canvas once at boot. Original art only — wajik-diamond medallion,
// never an oval; suits are shape + colour (art-bible §3 CVD rule).
import type { CardType, Color } from '@numerouno/rules';

// Main-thread code may import rules as types only (tests/unit/offline/host.test.ts guard), so the
// art keeps its own view of the catalog. `Record<CardType, …>` makes tsc fail if rules adds a type.
/** Per card type: suit family and the penalty its stamp prints (cards.md §2–§3). */
const CARD_SPEC: Record<CardType, { colored: boolean; draw?: number }> = {
  n0: { colored: true }, n1: { colored: true }, n2: { colored: true }, n3: { colored: true }, n4: { colored: true },
  n5: { colored: true }, n6: { colored: true }, n7: { colored: true }, n8: { colored: true }, n9: { colored: true }, n10: { colored: true },
  skip: { colored: true }, reverse: { colored: true }, draw2: { colored: true, draw: 2 }, draw4: { colored: true, draw: 4 },
  skipAll: { colored: true }, discardAll: { colored: true },
  wild: { colored: false }, wildDraw4: { colored: false, draw: 4 }, wildRevDraw4: { colored: false, draw: 4 },
  wildDraw6: { colored: false, draw: 6 }, wildDraw10: { colored: false, draw: 10 }, wildRoulette: { colored: false },
  wildDiscardAll: { colored: false }, wildRevDraw8: { colored: false, draw: 8 }, wildFinalAttack: { colored: false },
  wildSuddenDeath: { colored: false },
  awWild: { colored: false }, awReverse: { colored: false }, awSkip: { colored: false }, awSkipTwo: { colored: false },
  awDraw2: { colored: false, draw: 2 }, awDraw4: { colored: false, draw: 4 }, awTargetDraw2: { colored: false, draw: 2 }, awSwap: { colored: false },
};
/** Engine colours in rules order (COLORS); suits per art-bible §3. */
const COLORS: readonly Color[] = ['red', 'yellow', 'green', 'blue'];
const isNumber = (t: string): boolean => /^n\d+$/.test(t);

/** Rule variants that get their own face (cards.md §2): 7 with swap arrows, 0 with rotate arrows. */
export type Variant = 'swap' | 'rotate';

/** One atlas cell: a card face (type/colour/variant), a coin side, or the shared back. */
export interface Face {
  readonly type: CardType | 'back' | 'coinNoMercy' | 'coinMercy';
  readonly color: Color | null;
  readonly variant?: Variant;
}

// ponytail: 2048² RGBA canvas (~21 MB with mips), cells 160×224 — cards.md §5 asks for a 4096²
// KTX2/UASTC atlas (384×520 cells) + 2048² ETC1S fallback. Upgrade when the asset pipeline gains
// a Basis encoder (KTX2Loader + transcoder): bake this same drawAtlas output offline.
/** Atlas grid: 12×9 cells of 160×224 px (5:7) in a 2048² canvas, 4 px gutter inside each cell. */
export const ATLAS = { size: 2048, cols: 12, rows: 9, cellW: 160, cellH: 224, gutter: 4 } as const;

const VARIANTS: ReadonlyArray<[CardType, Variant]> = [['n7', 'swap'], ['n0', 'rotate']];
const TYPES = Object.keys(CARD_SPEC) as CardType[];

/** Every atlas cell in order: colored faces per suit, variant faces, wilds, coin sides, back. */
export const FACES: readonly Face[] = [
  ...TYPES.filter(t => CARD_SPEC[t].colored).flatMap(t => COLORS.map(color => ({ type: t, color }))),
  ...VARIANTS.flatMap(([type, variant]) => COLORS.map(color => ({ type, color, variant }))),
  ...TYPES.filter(t => !CARD_SPEC[t].colored).map(type => ({ type, color: null })),
  { type: 'coinNoMercy', color: null },
  { type: 'coinMercy', color: null },
  { type: 'back', color: null },
];

/** Cell of the shared card back (cards.md §4). */
export const BACK_INDEX = FACES.length - 1;
/** Last grid cell: plain paper, sampled by the card's edge strip. */
export const EDGE_INDEX = ATLAS.cols * ATLAS.rows - 1;
if (FACES.length > EDGE_INDEX) throw new Error('card atlas grid too small');

/** Atlas cell of a card face. Throws on an unknown type, a suit on a wild, a missing suit, or a bad variant. */
export function faceIndex(type: CardType, color: Color | null, variant?: Variant): number {
  const def = (CARD_SPEC as Record<string, { colored: boolean } | undefined>)[type];
  if (!def) throw new RangeError(`unknown card type ${type}`);
  if (def.colored !== (color !== null)) throw new RangeError(`card type ${type} ${def.colored ? 'needs' : 'has no'} suit`);
  if (variant && !VARIANTS.some(([t, v]) => t === type && v === variant)) throw new RangeError(`no ${variant} face for ${type}`);
  return FACES.findIndex(f => f.type === type && f.color === color && f.variant === variant);
}

/** UV rect of a cell (gutter excluded), v up as three.js samples a flipY canvas texture. */
export function uvRect(index: number): { u: number; v: number; w: number; h: number } {
  const { size, cols, cellW, cellH, gutter } = ATLAS;
  const col = index % cols, row = Math.floor(index / cols);
  return {
    u: (col * cellW + gutter) / size,
    v: 1 - ((row + 1) * cellH - gutter) / size,
    w: (cellW - 2 * gutter) / size,
    h: (cellH - 2 * gutter) / size,
  };
}

// ---- Art (cards.md §1–§4, art-bible §3 palette) ------------------------------------------
const INK = '#3B332C', PAPER = '#FAF3E7', GOLD = '#F0D48A', AMBER = '#E8A33D', DANGER = '#D95959';
const CORAL = '#F6A48B', LATTICE = '#4A4036';
type Glyph = 'tri' | 'circle' | 'diamond' | 'star';
/** Engine colour → suit (art-bible §3 order Suit 1–4): field hex + shape glyph. */
export const SUITS: Record<Color, { name: string; hex: string; glyph: Glyph }> = {
  red: { name: 'Bara', hex: '#F6A48B', glyph: 'tri' },
  yellow: { name: 'Laut', hex: '#8FD4CD', glyph: 'circle' },
  green: { name: 'Senja', hex: '#F2AEC1', glyph: 'diamond' },
  blue: { name: 'Ungu', hex: '#C5B8EE', glyph: 'star' },
};
// ponytail: Baloo 2 / Bungee are not bundled (offline single file); rounded system fallbacks.
// Bundle the two woff2 files and await document.fonts.load before drawAtlas when the brand story lands.
const NUM_FONT = (px: number): string => `800 ${px}px "Baloo 2", "Arial Rounded MT Bold", "Trebuchet MS", system-ui, sans-serif`;
const STAMP_FONT = (px: number): string => `900 ${px}px Bungee, Impact, "Arial Black", sans-serif`;

type G = CanvasRenderingContext2D;
const W = ATLAS.cellW - 2 * ATLAS.gutter, H = ATLAS.cellH - 2 * ATLAS.gutter; // card art box 152×216
const MX = W / 2, MY = H * 0.47; // medallion centre

function glyph(g: G, kind: Glyph, x: number, y: number, r: number, fill = INK): void {
  g.beginPath();
  if (kind === 'circle') g.arc(x, y, r * 0.85, 0, Math.PI * 2);
  else if (kind === 'tri') { g.moveTo(x, y - r); g.lineTo(x + r, y + r * 0.8); g.lineTo(x - r, y + r * 0.8); }
  else if (kind === 'diamond') { g.moveTo(x, y - r * 1.1); g.lineTo(x + r * 0.8, y); g.lineTo(x, y + r * 1.1); g.lineTo(x - r * 0.8, y); }
  else for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r * 1.05;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}

function pinwheel(g: G, x: number, y: number, r: number): void {
  (['tri', 'circle', 'diamond', 'star'] as const).forEach((k, i) => {
    const a = -Math.PI * 0.75 + (i * Math.PI) / 2;
    glyph(g, k, x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.34);
  });
}

function stroke(g: G, lw: number, color = INK): void { g.lineWidth = lw; g.strokeStyle = color; g.lineCap = g.lineJoin = 'round'; g.stroke(); }

/** Arc arrow from a0 to a1 (canvas angles), head at a1. */
function arrowArc(g: G, x: number, y: number, r: number, a0: number, a1: number, lw: number): void {
  g.beginPath(); g.arc(x, y, r, a0, a1, a1 < a0); stroke(g, lw);
  const px = x + Math.cos(a1) * r, py = y + Math.sin(a1) * r, d = a1 < a0 ? -1 : 1;
  const tx = -Math.sin(a1) * d, ty = Math.cos(a1) * d, nx = Math.cos(a1), ny = Math.sin(a1), h = lw * 1.8;
  g.beginPath(); g.moveTo(px + tx * h, py + ty * h); g.lineTo(px + nx * h, py + ny * h); g.lineTo(px - nx * h, py - ny * h);
  g.closePath(); g.fillStyle = INK; g.fill();
}

function arrowLine(g: G, x0: number, y0: number, x1: number, y1: number, lw: number): void {
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); stroke(g, lw);
  const a = Math.atan2(y1 - y0, x1 - x0), h = lw * 1.8;
  g.beginPath(); g.moveTo(x1 + Math.cos(a) * h, y1 + Math.sin(a) * h);
  g.lineTo(x1 + Math.cos(a + 2.2) * h, y1 + Math.sin(a + 2.2) * h); g.lineTo(x1 + Math.cos(a - 2.2) * h, y1 + Math.sin(a - 2.2) * h);
  g.closePath(); g.fillStyle = INK; g.fill();
}

function palm(g: G, x: number, y: number, r: number): void {
  g.beginPath();
  for (let i = 0; i < 4; i++) { const fx = x + (i - 1.5) * r * 0.26; g.moveTo(fx, y); g.lineTo(fx, y - r * (0.75 - Math.abs(i - 1.5) * 0.12)); }
  g.moveTo(x - r * 0.35, y + r * 0.2); g.lineTo(x - r * 0.7, y - r * 0.15);
  stroke(g, r * 0.22);
  g.beginPath(); g.roundRect(x - r * 0.48, y - r * 0.15, r * 0.96, r * 0.7, r * 0.25); g.fillStyle = INK; g.fill();
}

function stop(g: G, x: number, y: number, r: number): void {
  palm(g, x, y + r * 0.05, r * 0.62);
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); stroke(g, r * 0.13);
  g.beginPath(); g.moveTo(x - r * 0.7, y - r * 0.7); g.lineTo(x + r * 0.7, y + r * 0.7); stroke(g, r * 0.13);
}

function miniCard(g: G, x: number, y: number, w: number, a: number, fill: string, edge: string): void {
  g.save(); g.translate(x, y); g.rotate(a);
  g.beginPath(); g.roundRect(-w / 2, -w * 0.7, w, w * 1.4, w * 0.12); g.fillStyle = fill; g.fill(); stroke(g, Math.max(1.5, w * 0.08), edge);
  g.restore();
}

function backs(g: G, x: number, y: number, r: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const a = (i - (n - 1) / 2) * 0.35;
    miniCard(g, x + Math.sin(a) * r * 0.6, y - Math.cos(a) * r * 0.2 + r * 0.1, r * 0.75, a, INK, GOLD);
  }
}

function rays(g: G, x: number, y: number, r: number, n: number, color: string): void {
  g.beginPath();
  for (let i = 0; i < n; i++) { const a = (i * Math.PI * 2) / n; g.moveTo(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  stroke(g, r * 0.08, color);
}

function sparks(g: G, pts: ReadonlyArray<[number, number]>, r: number): void {
  for (const [x, y] of pts) {
    g.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, rr = i % 2 ? r * 0.3 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    g.closePath(); g.fillStyle = AMBER; g.fill(); stroke(g, 1.2);
  }
}

/** Penalty stamp (cards.md §3): scale + points + warmth escalate with the value. */
function stamp(g: G, x: number, y: number, n: number): void {
  const step = Math.max(0, Math.min(4, n / 2 - 1)), r = 17 * (1 + 0.15 * step), pts = 8 + 2 * step;
  if (step === 4) { g.save(); g.shadowColor = AMBER; g.shadowBlur = 12; }
  g.beginPath();
  for (let i = 0; i < pts * 2; i++) {
    const a = (i * Math.PI) / pts - Math.PI / 2;
    const rr = i % 2 ? r * 0.74 : r * (step === 4 && i % 4 === 0 ? 0.9 : 1); // +10: cracked, uneven edge
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  if (step >= 3) { const gr = g.createLinearGradient(x, y - r, x, y + r); gr.addColorStop(0, GOLD); gr.addColorStop(1, AMBER); g.fillStyle = gr; }
  else g.fillStyle = step === 0 ? PAPER : GOLD;
  g.fill();
  if (step === 4) g.restore();
  if (step === 2) stroke(g, 5, AMBER);
  stroke(g, 2);
  if (step >= 3) sparks(g, [[x - r * 1.15, y - r * 0.6], [x + r * 1.15, y - r * 0.5]], 4);
  g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = STAMP_FONT(n >= 10 ? r * 0.72 : r * 0.85);
  g.fillText(`+${n}`, x, y + 1);
}

function medallion(g: G): void {
  g.beginPath(); g.moveTo(MX, MY - 80); g.lineTo(MX + 62, MY); g.lineTo(MX, MY + 80); g.lineTo(MX - 62, MY); g.closePath();
  g.fillStyle = PAPER; g.fill(); stroke(g, 3);
}

function numeral(g: G, text: string, y: number, px: number): void {
  g.font = NUM_FONT(px); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 4; g.strokeStyle = INK; g.lineJoin = 'round'; g.strokeText(text, MX, y);
  g.fillStyle = INK; g.fillText(text, MX, y);
}

/** Big medallion art for a face; returns nothing, draws around (MX, MY). */
function centerArt(g: G, f: Face, suitHex: string): void {
  const t = f.type, def = t in CARD_SPEC ? CARD_SPEC[t as CardType] : undefined;
  const draw = def?.draw;
  const stampY = MY + 56;
  if (isNumber(t)) {
    numeral(g, t.slice(1), MY - (f.variant || t === 'n10' ? 10 : 2), t === 'n10' ? 62 : 80);
    if (t === 'n10') arrowArc(g, MX, MY + 34, 11, -2.6, 1.9, 3.5); // Play Again loop
    if (f.variant === 'swap') { arrowLine(g, MX - 18, MY + 30, MX + 18, MY + 30, 3.5); arrowLine(g, MX + 18, MY + 42, MX - 18, MY + 42, 3.5); }
    if (f.variant === 'rotate') { arrowArc(g, MX, MY + 36, 12, -2.8, -0.4, 3.5); arrowArc(g, MX, MY + 36, 12, 0.34, 2.74, 3.5); }
    return;
  }
  const isPin = def ? !def.colored : false;
  switch (t) {
    case 'skip': case 'awSkip': stop(g, MX, MY - 4, 30); break;
    case 'awSkipTwo': stop(g, MX - 14, MY - 12, 22); stop(g, MX + 14, MY + 10, 22); break;
    case 'reverse': case 'awReverse': arrowArc(g, MX, MY - 2, 26, -2.9, -0.5, 6); arrowArc(g, MX, MY - 2, 26, 0.24, 2.64, 6); break;
    case 'skipAll': [-0.5, 0, 0.5].forEach(a => { g.save(); g.translate(MX, MY + 18); g.rotate(a); palm(g, 0, -30, 18); g.restore(); }); break;
    case 'draw2': case 'awDraw2': backs(g, MX, MY - 8, 34, 2); break;
    case 'draw4': case 'awDraw4': backs(g, MX, MY - 8, 34, 3); break;
    case 'discardAll': case 'wildDiscardAll': {
      [-0.4, 0, 0.4].forEach((a, i) => miniCard(g, MX + (i - 1) * 13, MY - 34 + Math.abs(i - 1) * 4, 16, a, PAPER, INK));
      arrowLine(g, MX, MY - 16, MX, MY + 8, 4);
      g.beginPath(); g.moveTo(MX - 28, MY + 10); g.lineTo(MX - 22, MY + 30); g.lineTo(MX + 22, MY + 30); g.lineTo(MX + 28, MY + 10); g.closePath();
      g.fillStyle = t === 'discardAll' ? suitHex : GOLD; g.fill(); stroke(g, 3);
      if (t === 'wildDiscardAll') pinwheel(g, MX, MY + 52, 18);
      break;
    }
    case 'wildRoulette': {
      g.beginPath(); g.arc(MX, MY + 4, 36, 0, Math.PI * 2); g.fillStyle = GOLD; g.fill(); stroke(g, 3);
      g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; g.moveTo(MX, MY + 4); g.lineTo(MX + Math.cos(a) * 36, MY + 4 + Math.sin(a) * 36); } stroke(g, 1.5);
      pinwheel(g, MX, MY + 4, 26);
      g.beginPath(); g.moveTo(MX - 8, MY - 44); g.lineTo(MX + 8, MY - 44); g.lineTo(MX, MY - 28); g.closePath(); g.fillStyle = INK; g.fill();
      break;
    }
    case 'wildFinalAttack':
      rays(g, MX, MY, 44, 16, AMBER);
      [-0.6, -0.3, 0, 0.3, 0.6].forEach(a => { g.save(); g.translate(MX, MY + 26); g.rotate(a); miniCard(g, 0, -30, 22, 0, PAPER, INK); g.restore(); });
      break;
    case 'wildSuddenDeath':
      g.beginPath(); g.moveTo(MX - 22, MY - 34); g.lineTo(MX + 22, MY - 34); g.lineTo(MX, MY); g.lineTo(MX + 22, MY + 34); g.lineTo(MX - 22, MY + 34); g.lineTo(MX, MY); g.closePath();
      g.fillStyle = PAPER; g.fill(); stroke(g, 3);
      g.beginPath(); g.moveTo(MX - 14, MY - 26); g.lineTo(MX + 14, MY - 26); g.lineTo(MX, MY - 8); g.closePath(); g.fillStyle = AMBER; g.fill();
      g.beginPath(); g.moveTo(MX - 26, MY - 36); g.lineTo(MX + 26, MY - 36); g.moveTo(MX - 26, MY + 36); g.lineTo(MX + 26, MY + 36); stroke(g, 5);
      sparks(g, [[MX - 26, MY - 50], [MX + 24, MY - 48]], 6);
      break;
    case 'awTargetDraw2':
      backs(g, MX, MY - 8, 30, 2);
      g.beginPath(); g.arc(MX, MY - 6, 26, 0, Math.PI * 2);
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) { g.moveTo(MX + dx * 18, MY - 6 + dy * 18); g.lineTo(MX + dx * 34, MY - 6 + dy * 34); }
      stroke(g, 3);
      break;
    case 'awSwap':
      miniCard(g, MX - 18, MY - 6, 22, -0.2, PAPER, INK); miniCard(g, MX + 18, MY - 6, 22, 0.2, INK, GOLD);
      arrowArc(g, MX, MY - 6, 34, -2.4, -0.75, 4); arrowArc(g, MX, MY - 6, 34, 0.75, 2.4, 4);
      break;
    case 'coinNoMercy': glyph(g, 'tri', MX, MY - 14, 22); numeral(g, '×2', MY + 28, 34); break;
    case 'coinMercy': palm(g, MX, MY - 8, 30); numeral(g, '7', MY + 32, 34); break;
    default: break;
  }
  // Wilds: pinwheel in the medallion (cards.md §2); the reverse wilds add chasing arrows.
  if (t === 'wild' || t === 'awWild') pinwheel(g, MX, MY - 2, 48);
  else if (t === 'wildDraw4' || t === 'wildDraw6' || t === 'wildDraw10') pinwheel(g, MX, MY - 10, 40);
  else if (t === 'wildRevDraw4' || t === 'wildRevDraw8') {
    pinwheel(g, MX, MY - 10, 30); arrowArc(g, MX, MY - 10, 32, -2.9, -0.6, 4); arrowArc(g, MX, MY - 10, 32, 0.24, 2.54, 4);
  } else if (isPin && t !== 'wildRoulette' && t !== 'wildDiscardAll' && !t.startsWith('aw')) pinwheel(g, MX, MY + 46, 16);
  if (t === 'wildDraw10') sparks(g, [[MX - 40, MY - 30], [MX + 40, MY - 34], [MX + 34, MY + 28]], 6);
  if (draw) stamp(g, MX, stampY, draw);
}

/** Corner index (cards.md §1): numeral/icon + suit glyph (or pinwheel for wilds). */
function corner(g: G, f: Face, s: Glyph | null): void {
  const t = f.type, draw = CARD_SPEC[t as CardType]?.draw, x = 18;
  g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (isNumber(t)) { g.font = NUM_FONT(t === 'n10' ? 24 : 30); g.fillText(t.slice(1), x, 24); }
  else if (draw) { g.font = STAMP_FONT(draw >= 10 ? 13 : 16); g.fillText(`+${draw}`, x + 2, 22); }
  else if (t === 'skip' || t === 'awSkip' || t === 'skipAll' || t === 'awSkipTwo') stop(g, x, 22, 10);
  else if (t === 'reverse' || t === 'awReverse') { arrowArc(g, x, 22, 9, -2.9, -0.5, 2.5); arrowArc(g, x, 22, 9, 0.24, 2.64, 2.5); }
  else if (t === 'discardAll' || t === 'wildDiscardAll') { arrowLine(g, x, 12, x, 28, 3); g.beginPath(); g.moveTo(x - 9, 30); g.lineTo(x + 9, 30); stroke(g, 3); }
  else if (t === 'wildRoulette') { g.beginPath(); g.arc(x, 22, 9, 0, Math.PI * 2); stroke(g, 2.5); }
  else if (t === 'wildFinalAttack') rays(g, x, 22, 11, 8, INK);
  else if (t === 'wildSuddenDeath') { g.beginPath(); g.moveTo(x - 7, 12); g.lineTo(x + 7, 12); g.lineTo(x - 7, 32); g.lineTo(x + 7, 32); g.closePath(); stroke(g, 2.5); }
  else if (t === 'awSwap') { arrowLine(g, x - 8, 17, x + 8, 17, 2.5); arrowLine(g, x + 8, 27, x - 8, 27, 2.5); }
  if (s) glyph(g, s, x, 52, 10);
  else pinwheel(g, x, 52, 18);
}

function fieldFill(g: G, top: string, bottom: string): void {
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, top); gr.addColorStop(1, bottom);
  g.fillStyle = gr; g.fillRect(-ATLAS.gutter, -ATLAS.gutter, ATLAS.cellW, ATLAS.cellH);
  // Original parang-diagonal micro-pattern at 6% (cards.md §1): bands + small wajik dots.
  g.save(); g.globalAlpha = 0.06; g.beginPath();
  for (let k = -H; k < W + H; k += 18) { g.moveTo(k, 0); g.lineTo(k + H, H); }
  stroke(g, 5);
  for (let k = -H; k < W + H; k += 18) for (let y = 9; y < H; y += 18) glyph(g, 'diamond', k + y + 9, y, 3);
  g.restore();
}

function back(g: G): void {
  g.fillStyle = INK; g.fillRect(-ATLAS.gutter, -ATLAS.gutter, ATLAS.cellW, ATLAS.cellH);
  g.beginPath(); // kawung-inspired interlocking circles, tone-on-tone (cards.md §4)
  for (let y = 0; y <= H; y += 24) for (let x = 0; x <= W; x += 24) { g.moveTo(x + 17, y); g.arc(x, y, 17, 0, Math.PI * 2); }
  stroke(g, 3, LATTICE);
  g.beginPath(); g.roundRect(W * 0.04, W * 0.04, W * 0.92, H - W * 0.08, 8); stroke(g, 3, GOLD);
  g.beginPath();
  for (let i = 0; i < 24; i++) { const a = (i * Math.PI) / 12, r = i % 2 ? 22 : 30; g.lineTo(MX + Math.cos(a) * r, H / 2 + Math.sin(a) * r); }
  g.closePath(); g.fillStyle = GOLD; g.fill();
  g.fillStyle = INK; g.font = STAMP_FONT(11); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('AMPUN!', MX, H / 2 + 1);
}

function drawFace(g: G, f: Face): void {
  if (f.type === 'back') return back(g);
  const suit = f.color ? SUITS[f.color] : null;
  const threat = f.type === 'wildSuddenDeath' || f.type === 'wildFinalAttack';
  if (f.type === 'coinNoMercy' || f.type === 'coinMercy') {
    fieldFill(g, PAPER, PAPER);
    g.beginPath(); g.arc(MX, MY + 4, 64, 0, Math.PI * 2); g.fillStyle = GOLD; g.fill(); stroke(g, 3);
    return centerArt(g, f, GOLD);
  }
  const hex = suit ? suit.hex : GOLD;
  fieldFill(g, mix(hex, PAPER, 0.25), threat ? CORAL : hex); // soft top-to-bottom warmth (cards.md §1)
  if (threat) { // §3 threat tier: cracks from the medallion + soft danger rim, never darker
    g.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7 + 0.3; let x = MX + Math.cos(a) * 60, y = MY + Math.sin(a) * 76; g.moveTo(x, y);
      for (let k = 1; k <= 3; k++) { x += Math.cos(a + (k % 2 ? 0.5 : -0.5)) * 14; y += Math.sin(a + (k % 2 ? 0.5 : -0.5)) * 14; g.lineTo(x, y); }
    }
    stroke(g, 1.5, 'rgba(59,51,44,0.45)');
    g.beginPath(); g.roundRect(3, 3, W - 6, H - 6, 9); stroke(g, 5, DANGER);
  }
  medallion(g);
  centerArt(g, f, hex);
  corner(g, f, suit?.glyph ?? null);
  g.save(); g.translate(W, H); g.rotate(Math.PI); corner(g, f, suit?.glyph ?? null); g.restore(); // mirrored index
}

function mix(a: string, b: string, t: number): string {
  const p = (h: string, i: number): number => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map(i => Math.round(p(a, i) * (1 - t) + p(b, i) * t)).join(',')})`;
}

/** Paints every face, the back and the paper edge cell into a 2D context of ATLAS.size². */
export function drawAtlas(g: G): void {
  const cell = (i: number, paint: () => void): void => {
    g.save(); g.translate((i % ATLAS.cols) * ATLAS.cellW + ATLAS.gutter, Math.floor(i / ATLAS.cols) * ATLAS.cellH + ATLAS.gutter);
    g.beginPath(); g.rect(-ATLAS.gutter, -ATLAS.gutter, ATLAS.cellW, ATLAS.cellH); g.clip();
    paint(); g.restore();
  };
  FACES.forEach((f, i) => cell(i, () => drawFace(g, f)));
  cell(EDGE_INDEX, () => { g.fillStyle = PAPER; g.fillRect(-ATLAS.gutter, -ATLAS.gutter, ATLAS.cellW, ATLAS.cellH); });
}
