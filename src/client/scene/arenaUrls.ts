// M4-E1-S01 lazy arena files (assets/m4/arenas/<id>/): basename → emitted URL. Eager ?url globs are URL strings
// only, so the main chunk grows by a few hundred bytes and each file is fetched when its arena is picked.
// The single-file build carries no extra arena: MODE folds at build time, the glob is dropped, the files are
// never inlined (each arena would add ~3 MB of base64). No three.js here: the menu imports it.
const urls: Record<string, string> = import.meta.env.MODE === 'single' ? {} : Object.fromEntries(
  Object.entries(import.meta.glob('../../../assets/m4/arenas/*/*.{glb,ktx2}', { query: '?url', import: 'default', eager: true }) as Record<string, string>)
    .map(([path, url]) => [path.split('/').slice(-2).join('/'), url]),
);

/** Emitted URL of `<id>/<file>` in this build, undefined when the build does not carry it. */
export const arenaUrl = (id: string, file: string): string | undefined => urls[`${id}/${file}`];
/** True when this build can show arena `id` (warung always: it is the M1 pack). */
export const ARENA_BUILT = (id: string): boolean => id === 'warung' || arenaUrl(id, `${id}.glb`) !== undefined;
