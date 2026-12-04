import { describe, expect, it } from 'vitest';
import { precacheList } from '../../../src/client/pwa/precache';

describe('precacheList', () => {
  it('keeps shell files, drops maps, the SW and lazy arena files', () => {
    const out = precacheList([
      { fileName: 'index.html' },
      { fileName: 'assets/index-a1.js' },
      { fileName: 'assets/index-a1.js.map' },
      { fileName: 'sw.js' },
      { fileName: 'assets/basis_transcoder-b2.wasm', originalFileNames: ['node_modules/three/examples/jsm/libs/basis/basis_transcoder.wasm'] },
      { fileName: 'assets/rooftop-c3.glb', originalFileNames: ['assets/m4/arenas/rooftop/rooftop.glb'] },
      { fileName: 'assets/warung-d4.glb', originalFileNames: ['assets/m1/warung.glb'] },
    ]);
    expect(out).toEqual(['assets/basis_transcoder-b2.wasm', 'assets/index-a1.js', 'assets/warung-d4.glb', 'index.html']);
  });
});
