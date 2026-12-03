import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { FLAT, FLAT_GOLD } from './lowpoly';

/**
 * Models built in Blender (tools/blender/) and compressed with meshopt (tools/compress_models.sh).
 * Every model uses the same three materials by name; they are swapped here for the shared
 * game materials so the height fog, flat shading and quality settings apply to them too.
 */
export const MODELS = [
  'temple', 'gate', 'wall_segment', 'hall', 'residence', 'stupa', 'wheel_gallery', 'wheel_house',
  'nature', 'jigme', 'monk', 'novice', 'anims', 'props',
] as const;
export type ModelName = (typeof MODELS)[number];
export type Models = Record<ModelName, GLTF>;

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

export async function loadModels(onProgress: (done: number, total: number) => void): Promise<Models> {
  let done = 0;
  const entries = await Promise.all(
    MODELS.map(async (name) => {
      const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}models/${name}.glb`);
      onProgress(++done, MODELS.length);
      return [name, gltf] as const;
    }),
  );
  return Object.fromEntries(entries) as Models;
}

/** Characters are smooth-shaded, to contrast with the faceted world (CLAUDE.md). */
export const SMOOTH = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 });
export const SMOOTH_GOLD = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.4,
  metalness: 0.35,
  emissive: '#4a3000',
  emissiveIntensity: 0.35,
});
/** Jigme's glowing eyes: brighter than white so bloom picks them up. */
export const EYES = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 7, 6.2), toneMapped: false });

const GAME_MATERIALS: THREE.Material[] = [FLAT, FLAT_GOLD, SMOOTH, SMOOTH_GOLD, EYES];

function swap(m: THREE.Material, smooth: boolean): THREE.Material {
  if (GAME_MATERIALS.includes(m)) return m;
  const n = m.name.toLowerCase();
  if (n.includes('glow')) return EYES;
  if (n.includes('gold')) return smooth ? SMOOTH_GOLD : FLAT_GOLD;
  return smooth ? SMOOTH : FLAT;
}

/** Replace the exported materials with the shared game materials. */
export function applyMaterials(root: THREE.Object3D, { smooth = false, shadows = true } = {}) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => swap(m, smooth)) : swap(mesh.material, smooth);
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
  });
  return root;
}

const tmp = new THREE.Matrix4();
const inv = new THREE.Matrix4();

/**
 * Draw many copies of a static model cheaply: one InstancedMesh per mesh in the model.
 * `placements` are world matrices for the model's root.
 */
export function instanceModel(src: THREE.Object3D, placements: THREE.Matrix4[], { shadows = true, colors }: { shadows?: boolean; colors?: THREE.Color[] } = {}) {
  const group = new THREE.Group();
  group.name = src.name + '_instances';
  if (!placements.length) return group;
  src.updateMatrixWorld(true);
  inv.copy(src.matrixWorld).invert();
  src.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const rel = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
    const mat = Array.isArray(mesh.material) ? mesh.material.map((x) => swap(x, false)) : swap(mesh.material, false);
    const im = new THREE.InstancedMesh(mesh.geometry, mat, placements.length);
    placements.forEach((m, i) => im.setMatrixAt(i, tmp.multiplyMatrices(m, rel)));
    if (colors) colors.forEach((c, i) => im.setColorAt(i, c));
    im.castShadow = shadows;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    group.add(im);
  });
  return group;
}

/** Find a named node (GLTFLoader strips dots from names, so compare without them). */
export function findNode(root: THREE.Object3D, name: string) {
  const want = name.replace(/\./g, '');
  let hit: THREE.Object3D | undefined;
  root.traverse((o) => {
    if (!hit && o.name.replace(/\./g, '') === want) hit = o;
  });
  return hit;
}

/** World matrix for a model standing at (x, z) on the ground, turned so its front (+X) faces `facing` radians. */
export function placeAt(x: number, z: number, frontAngle: number, scale = 1, y = 0) {
  // Rotating +X by rotY about +Y gives (cos rotY, 0, -sin rotY); solve for a front pointing at frontAngle (atan2(z, x)).
  const rotY = -frontAngle;
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY),
    new THREE.Vector3(scale, scale, scale),
  );
}

/**
 * Wrap a node in a group pivoting at `pivot` (world space), so it can spin about a vertical
 * axis through that point. Needed because meshopt quantization moves and scales mesh nodes.
 */
export function spinner(node: THREE.Object3D, pivot: THREE.Vector3) {
  const parent = node.parent!;
  parent.updateWorldMatrix(true, false);
  const g = new THREE.Group();
  g.name = node.name + '_spin';
  g.position.copy(parent.worldToLocal(pivot.clone()));
  parent.add(g);
  g.updateWorldMatrix(false, false);
  g.attach(node);
  return g;
}
