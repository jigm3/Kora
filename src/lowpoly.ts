import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SimplexNoise } from 'three/examples/jsm/math/SimplexNoise.js';

/** Seeded PRNG (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const simplex = new SimplexNoise({ random: rng(1959) });
export const noise2 = (x: number, y: number) => simplex.noise(x, y);

export function fbm(x: number, y: number, octaves = 4) {
  let a = 0.5;
  let f = 1;
  let s = 0;
  for (let i = 0; i < octaves; i++) {
    s += a * simplex.noise(x * f, y * f);
    f *= 2.03;
    a *= 0.5;
  }
  return s;
}

/** Sharp ridges, good for mountain ranges. 0..~1 */
export function ridged(x: number, y: number, octaves = 5) {
  let a = 0.5;
  let f = 1;
  let s = 0;
  let w = 1;
  for (let i = 0; i < octaves; i++) {
    let n = 1 - Math.abs(simplex.noise(x * f, y * f));
    n *= n;
    n *= w;
    w = Math.min(1, n * 2);
    s += n * a;
    f *= 2.1;
    a *= 0.5;
  }
  return s;
}

/** One shared material for all vertex-colored, flat-shaded static geometry. */
export const FLAT = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92, metalness: 0 });
export const FLAT_GOLD = new THREE.MeshStandardMaterial({
  vertexColors: true,
  flatShading: true,
  roughness: 0.45,
  metalness: 0.3,
  emissive: '#4a3000',
  emissiveIntensity: 0.35,
});

/**
 * Move vertices by a small random offset. Vertices at the same position move together,
 * so the surface stays closed.
 */
export function jitter(geo: THREE.BufferGeometry, amount: number | THREE.Vector3, seed = 1, keep?: (p: THREE.Vector3) => boolean) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const r = rng(seed);
  const moved = new Map<string, THREE.Vector3>();
  const a = typeof amount === 'number' ? new THREE.Vector3(amount, amount, amount) : amount;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    if (keep?.(p)) continue;
    const key = `${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)}`;
    let d = moved.get(key);
    if (!d) {
      d = new THREE.Vector3((r() - 0.5) * 2 * a.x, (r() - 0.5) * 2 * a.y, (r() - 0.5) * 2 * a.z);
      moved.set(key, d);
    }
    pos.setXYZ(i, p.x + d.x, p.y + d.y, p.z + d.z);
  }
  pos.needsUpdate = true;
  return geo;
}

export type FaceColor = (centroid: THREE.Vector3, normal: THREE.Vector3, r: () => number) => THREE.ColorRepresentation;

/**
 * Convert to non-indexed triangles and give each face its own color, so flat shading reads as
 * hand-painted facets. `color` may be a fixed color (with lightness jitter) or a function of the face.
 */
export function paint(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation | FaceColor, vary = 0.04, seed = 7) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  const pos = g.attributes.position as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);
  const r = rng(seed);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const centroid = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const col = new THREE.Color();
  const base = typeof color === 'function' ? null : new THREE.Color(color);
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    centroid.copy(a).add(b).add(c).divideScalar(3);
    normal.subVectors(c, b).cross(new THREE.Vector3().subVectors(a, b)).normalize();
    if (base) col.copy(base);
    else col.set((color as FaceColor)(centroid, normal, r));
    if (vary) col.offsetHSL((r() - 0.5) * vary * 0.25, 0, (r() - 0.5) * vary);
    for (let k = 0; k < 3; k++) cols.set([col.r, col.g, col.b], (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  g.computeVertexNormals();
  return g;
}

/** Collects painted pieces and merges them into a single mesh. */
export class Batch {
  private parts: THREE.BufferGeometry[] = [];
  add(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation | FaceColor, opts: { vary?: number; at?: THREE.Vector3; rotY?: number; matrix?: THREE.Matrix4; seed?: number } = {}) {
    const g = paint(geo, color, opts.vary ?? 0.04, opts.seed ?? this.parts.length * 13 + 1);
    if (opts.matrix) g.applyMatrix4(opts.matrix);
    if (opts.rotY) g.rotateY(opts.rotY);
    if (opts.at) g.translate(opts.at.x, opts.at.y, opts.at.z);
    this.parts.push(g);
    return g;
  }
  get empty() {
    return this.parts.length === 0;
  }
  build(material: THREE.Material = FLAT, shadows = true) {
    const merged = mergeGeometries(this.parts, false)!;
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
    return mesh;
  }
}

/** A box whose top is pulled in on all sides: the tapered silhouette of Tibetan walls. */
export function taperedBox(w: number, h: number, d: number, taper: number, sides: { x?: boolean; z?: boolean } = { x: true, z: true }) {
  const g = new THREE.BoxGeometry(w, h, d);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) > 0) {
      if (sides.x !== false) pos.setX(i, pos.getX(i) - Math.sign(pos.getX(i)) * taper);
      if (sides.z !== false) pos.setZ(i, pos.getZ(i) - Math.sign(pos.getZ(i)) * taper);
    }
  }
  return g;
}

/** Flat-shaded standard material with a single color. */
export function flat(color: THREE.ColorRepresentation, opts: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9, ...opts });
}

export const COLORS = {
  maroon: '#7a2a22',
  maroonLight: '#8e3328',
  gold: '#d4a23a',
  whitewash: '#f2ede4',
  frame: '#1f1a17',
  wood: '#5b3721',
  woodDark: '#3a2216',
  stone: '#8c8fae',
  stoneDark: '#6f7396',
  red: '#c0392b',
  blue: '#1d4e89',
  green: '#2f7d4b',
  snow: '#eef0fb',
};
