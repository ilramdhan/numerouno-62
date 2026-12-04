// M1-E4-S07 pure helpers for the PWA build step (used by vite.config.ts, unit-tested).
export interface Emitted { fileName: string; originalFileNames?: string[] }

/** Lazy arena packs (assets/m4/arenas/*) are runtime-cached on first fetch, not precached (too big). */
const LAZY = /(^|\/)assets\/m4\/arenas\//;

/** URLs the service worker precaches: every emitted file but source maps, the SW itself and lazy arenas. */
export function precacheList(files: Emitted[]): string[] {
  return files
    .filter(f => !f.fileName.endsWith('.map') && f.fileName !== 'sw.js' && !(f.originalFileNames ?? []).some(o => LAZY.test(o.replaceAll('\\', '/'))))
    .map(f => f.fileName)
    .sort();
}
