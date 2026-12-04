// Meshopt-compress an UNSKINNED glb without quantisation (flair.glb).
//   NODE_PATH=<node_modules of @gltf-transform/cli> node scripts/avatar_pack_static.cjs <in.glb> <out.glb>
// Why not `gltf-transform meshopt`: its quantise step moves each mesh into a unit box and puts the
// de-quantisation scale + translation on the mesh's node. For the flair props the node origin IS the
// convention (origin = contact point on the table, the game sets the node's position), so the nodes
// must stay identity and the vertices must stay in metres. Vertex order is still optimised (reorder)
// and the buffers are meshopt-compressed (EXT_meshopt_compression, attributes mode, float data).
const { NodeIO } = require('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = require('@gltf-transform/extensions');
const { reorder } = require('@gltf-transform/functions');
const { MeshoptDecoder, MeshoptEncoder } = require('meshoptimizer');

(async () => {
  await MeshoptDecoder.ready; await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const [src, dst] = process.argv.slice(2);
  const doc = await io.read(src);
  await doc.transform(reorder({ encoder: MeshoptEncoder, target: 'size' }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(dst, doc);
})().catch((e) => { console.error(e); process.exit(1); });
