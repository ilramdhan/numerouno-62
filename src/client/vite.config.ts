// pnpm build:single -> dist-single/index.html: one file with everything
//                      inlined, which every check opens from disk
// pnpm build        -> dist/: the folder build, for shipping (itch.io, a website)
// Both outputs go to the repo root, not into this package. Playwright has its own config.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => ({
  // Relative paths, so the build works from any folder, itch.io included.
  base: './',
  // Assets are imported in the code (new URL('../assets/x.png', import.meta.url)),
  // so Vite hashes them and the single file inlines them. A public folder would
  // not be inlined, so there is none.
  publicDir: false,
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  // The game's page only: other pages in the project (one-shots in prototypes/)
  // are not scanned for packages.
  optimizeDeps: { entries: ['index.html'] },
  build: {
    outDir: fileURLToPath(new URL(mode === 'single' ? '../../dist-single' : '../../dist', import.meta.url)),
    emptyOutDir: true,
  },
}));
