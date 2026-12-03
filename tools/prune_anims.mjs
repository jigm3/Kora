// Drop the empty stub clips Blender's glTF exporter writes for the UAL actions removed in
// build_characters.py, keeping only the clips the game uses. Usage: node tools/prune_anims.mjs public/models/anims.glb
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const KEEP = new Set([
  'Idle_Loop', 'Walk_Loop', 'Walk_Formal_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Idle_Torch_Loop', 'Interact',
  'Sitting_Idle_Loop', 'Idle_Talking_Loop', 'Jump_Start', 'Jump_Loop', 'Jump_Land', 'Fixing_Kneeling', 'Debate_Clap',
]);
const file = process.argv[2];
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression])
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(file);
const root = doc.getRoot();
for (const a of root.listAnimations()) if (!KEEP.has(a.getName())) a.dispose();
await doc.transform(prune());
const names = root.listAnimations().map((a) => a.getName());
const missing = [...KEEP].filter((n) => !names.includes(n));
if (missing.length) throw new Error(`missing clips: ${missing}`);
await io.write(file, doc);
console.log(`${file}: ${names.length} clips`);
