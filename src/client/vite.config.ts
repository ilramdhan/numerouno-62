// pnpm build:single -> dist-single/index.html: one file with everything
//                      inlined, which every check opens from disk
// pnpm build        -> dist/: the folder build, for shipping (itch.io, a website)
// Both outputs go to the repo root, not into this package. Playwright has its own config.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { precacheList } from './pwa/precache';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const ICONS = [['icon-192.png', 'app_icon_192.png', '192x192', 'any'], ['icon-512.png', 'app_icon_512.png', '512x512', 'any'],
  ['icon-maskable-512.png', 'app_icon_maskable_512.png', '512x512', 'maskable']] as const;

// M1-E4-S07 PWA shell for dist/ only: manifest, icons, and sw.js with the build's file list + a version hash.
function pwa(): Plugin {
  return {
    name: 'numerouno-pwa',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'link', attrs: { rel: 'manifest', href: './manifest.webmanifest' }, injectTo: 'head' as const },
      { tag: 'meta', attrs: { name: 'theme-color', content: '#3B332C' }, injectTo: 'head' as const }],
    generateBundle(_, bundle) {
      const emit = (fileName: string, source: string | Uint8Array) => this.emitFile({ type: 'asset', fileName, source });
      emit('manifest.webmanifest', JSON.stringify({
        name: 'NumeroUno +62', short_name: 'NumeroUno', id: './', start_url: './', scope: './', display: 'standalone', orientation: 'any',
        theme_color: '#3B332C', background_color: '#FAF3E7', // brand ink / paper (assets/m1/brand/palette.json)
        icons: ICONS.map(([f, , sizes, purpose]) => ({ src: `./${f}`, sizes, type: 'image/png', purpose })),
      }, null, 2));
      for (const [f, src] of ICONS) emit(f, readFileSync(here(`../../assets/m1/brand/logo/${src}`)));
      const files = [...Object.values(bundle).map(o => ({ fileName: o.fileName, originalFileNames: o.type === 'asset' ? o.originalFileNames : [] })),
        ...ICONS.map(([f]) => ({ fileName: f })), { fileName: 'manifest.webmanifest' }];
      const list = ['./', ...precacheList(files)];
      // Hashed names change with content, so the list alone is the version (index.html content too).
      const version = createHash('sha1').update(list.join('\n')).update(String((bundle['index.html'] as { source?: string })?.source ?? '')).digest('hex').slice(0, 10);
      emit('sw.js', readFileSync(here('./sw.js'), 'utf8').replace('__VERSION__', () => version).replace('__PRECACHE__', () => JSON.stringify(list)));
    },
  };
}

export default defineConfig(({ mode }) => ({
  // Relative paths, so the build works from any folder, itch.io included.
  base: './',
  // Assets are imported in the code (new URL('../assets/x.png', import.meta.url)),
  // so Vite hashes them and the single file inlines them. A public folder would
  // not be inlined, so there is none.
  publicDir: false,
  plugins: mode === 'single' ? [viteSingleFile()] : [pwa()],
  // The game's page only: other pages in the project (one-shots in prototypes/)
  // are not scanned for packages.
  optimizeDeps: { entries: ['index.html'] },
  build: {
    outDir: fileURLToPath(new URL(mode === 'single' ? '../../dist-single' : '../../dist', import.meta.url)),
    emptyOutDir: true,
    manifest: mode !== 'single', // tools/check-bundle.mjs walks it to size the boot chunks
  },
}));
