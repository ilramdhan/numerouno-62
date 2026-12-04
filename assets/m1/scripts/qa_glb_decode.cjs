// Decode shipped glbs for the QA checks: meshopt + quantisation removed, plain float accessors.
//   NODE_PATH=<node_modules of @gltf-transform/cli> node scripts/qa_glb_decode.cjs <outDir> <in.glb>...
// Used by scripts/qa_lib.py (decoded_glbs). Reads only; writes into <outDir> (a work directory, never shipped).
const path = require('path');
const { NodeIO } = require('@gltf-transform/core');
const { ALL_EXTENSIONS } = require('@gltf-transform/extensions');
const { dequantize } = require('@gltf-transform/functions');
const { MeshoptDecoder, MeshoptEncoder } = require('meshoptimizer');

(async () => {
  await MeshoptDecoder.ready; await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const [outDir, ...files] = process.argv.slice(2);
  for (const f of files) {
    const doc = await io.read(f);
    await doc.transform(dequantize());
    for (const ext of doc.getRoot().listExtensionsUsed()) {
      if (['EXT_meshopt_compression', 'KHR_mesh_quantization'].includes(ext.extensionName)) ext.dispose();
    }
    for (const t of doc.getRoot().listTextures()) t.dispose();     // the checks need geometry and keys only
    await io.write(path.join(outDir, path.basename(f)), doc);
  }
})().catch((e) => { console.error(e); process.exit(1); });
