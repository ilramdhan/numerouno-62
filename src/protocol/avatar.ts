// Avatar id (M3-E5-S02): "skin.hair.hairVariant.top.colourway.acc.accVariant.flair", eight dot-separated indices into the
// lists below (the order of assets/m1/avatars/palette.json; tests/unit/server/profile.test.ts keeps them in step).
// Validated on the server (POST /api/profile) and decoded on the client into a scene preset.

/** Slot option ids, in index order. */
export const AVATAR_SKINS = ['langsat', 'kuning', 'sawo_muda', 'sawo', 'sawo_matang', 'kopi'] as const;
export const AVATAR_HAIRS = ['slick', 'peci', 'hijab', 'bucket', 'helm_ojek', 'curly', 'ponytail', 'cap'] as const;
export const AVATAR_TOPS = ['tee', 'batik', 'jacket', 'jersey', 'koko', 'hoodie'] as const;
export const AVATAR_ACCS = ['none', 'glasses', 'headphones', 'towel_shoulder', 'lollipop'] as const;
export const AVATAR_FLAIRS = ['kopi', 'teh', 'es_jeruk', 'gorengan'] as const;
/** Colour variants per slot: hair/headwear and skin 6, top colourway and accessory 4. */
export const AVATAR_COUNTS = { skin: 6, hairVariant: 6, colourway: 4, accVariant: 4 } as const;
/** Hair kinds a given accessory clips with (palette.json `incompatible`). */
const CLASH: Record<string, readonly string[]> = { headphones: ['helm_ojek', 'bucket'] };

/** The eight slot indices of an avatar id. */
export interface AvatarSlots { skin: number; hair: number; hairVariant: number; top: number; colourway: number; acc: number; accVariant: number; flair: number }
const KEYS = ['skin', 'hair', 'hairVariant', 'top', 'colourway', 'acc', 'accVariant', 'flair'] as const;
const MAX = [AVATAR_COUNTS.skin, AVATAR_HAIRS.length, AVATAR_COUNTS.hairVariant, AVATAR_TOPS.length, AVATAR_COUNTS.colourway, AVATAR_ACCS.length, AVATAR_COUNTS.accVariant, AVATAR_FLAIRS.length];

/** Decodes an avatar id; null unless it is well formed, in range and clash-free. */
export function parseAvatarId(id: unknown): AvatarSlots | null {
  if (typeof id !== 'string' || !/^\d(?:\.\d){7}$/.test(id)) return null;
  const n = id.split('.').map(Number);
  if (n.some((v, i) => v >= MAX[i]!)) return null;
  const s = Object.fromEntries(KEYS.map((k, i) => [k, n[i]!])) as unknown as AvatarSlots;
  if (CLASH[AVATAR_ACCS[s.acc]]?.includes(AVATAR_HAIRS[s.hair])) return null;
  return s;
}

/** Encodes slot indices; the caller guarantees range (use parseAvatarId to check). */
export const encodeAvatarId = (s: AvatarSlots): string => KEYS.map(k => s[k]).join('.');
/** The avatar a fresh profile shows in the picker. */
export const DEFAULT_AVATAR_ID = '2.0.0.0.0.0.0.0';
