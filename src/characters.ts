import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Batch, jitter } from './lowpoly';

type Kind = 'jigme' | 'monk' | 'novice';
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Characters are smooth-shaded low-poly, to contrast with the faceted world (CLAUDE.md). */
const SMOOTH = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0 });
const GOLD = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.3, emissive: '#4a3000', emissiveIntensity: 0.35 });
const EYES = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 7, 6.2), toneMapped: false });

const P = {
  maroon: '#7a2a22',
  maroonDeep: '#5e1f19',
  saffron: '#e0a030',
  skin: '#b27c55',
  gold: '#d4a23a',
};

/** Downward limb segment: a tapered prism with its top at the origin. */
function limb(rTop: number, rBot: number, len: number, sides = 7) {
  return new THREE.CylinderGeometry(rTop, rBot, len, sides).translate(0, -len / 2, 0);
}

/** Merge the batch with shared vertices so normals are smoothed across faces. */
function build(b: Batch, mat: THREE.Material = SMOOTH) {
  const mesh = b.build(mat, true);
  const g = mesh.geometry;
  g.deleteAttribute('normal');
  const merged = mergeVertices(g, 1e-4);
  merged.computeVertexNormals();
  mesh.geometry = merged;
  g.dispose();
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * A low-poly figure with a simple joint hierarchy (hips, knees, shoulders, elbows, neck)
 * and a procedural walk. Faces +Z; the figure's right side is -X.
 * Placeholder until rigged models from the asset pipeline replace it.
 */
export class Figure {
  root = new THREE.Group();
  private hips = new THREE.Group();
  private chest = new THREE.Group();
  private head = new THREE.Group();
  private thigh = [new THREE.Group(), new THREE.Group()]; // [right, left]
  private shin = [new THREE.Group(), new THREE.Group()];
  private upper = [new THREE.Group(), new THREE.Group()];
  private fore = [new THREE.Group(), new THREE.Group()];
  private skirt?: THREE.Object3D;
  private handWheel?: THREE.Object3D;
  private phase = Math.random() * 6;
  private walkBlend = 0;
  private time = Math.random() * 10;
  /** Right-arm reach (turning a wheel), 0..1. */
  reach = 0;

  constructor(kind: Kind) {
    const jigme = kind === 'jigme';
    this.root.add(this.hips);
    this.hips.position.y = 0.92;

    // ---- Body: robe from shoulders to below the knees (Jigme) or vest, shawl and lower robe (monks).
    const body = new Batch();
    if (jigme) {
      body.add(new THREE.CylinderGeometry(0.19, 0.25, 0.68, 9).scale(1, 1, 0.8), P.maroon, { at: V(0, 0.28, 0), vary: 0 });
      body.add(new THREE.CylinderGeometry(0.17, 0.19, 0.05, 9).scale(1, 1, 0.8), '#3a2418', { at: V(0, 0.02, 0), vary: 0 }); // belt
      // Saffron scarf wrapped around the neck, with a tail down the front.
      body.add(new THREE.TorusGeometry(0.12, 0.055, 6, 10).rotateX(Math.PI / 2).scale(1, 1, 0.9), P.saffron, { at: V(0, 0.6, 0), vary: 0 });
      body.add(new THREE.BoxGeometry(0.08, 0.26, 0.04).rotateZ(0.12), P.saffron, { at: V(-0.06, 0.46, 0.14), vary: 0 });
    } else {
      body.add(new THREE.CylinderGeometry(0.17, 0.16, 0.2, 8), P.maroonDeep, { at: V(0, 0.02, 0), vary: 0 });
      body.add(new THREE.CylinderGeometry(0.19, 0.16, 0.48, 8).scale(1, 1, 0.74), P.saffron, { at: V(0, 0.33, 0), vary: 0 });
      for (const sx of [-1, 1]) body.add(new THREE.TorusGeometry(0.075, 0.016, 4, 8).rotateY(Math.PI / 2), '#1d4e89', { at: V(sx * 0.18, 0.5, 0), vary: 0 });
      // Zen: the maroon shawl, over the left shoulder and under the right arm.
      const zen = new THREE.CylinderGeometry(0.235, 0.215, 0.34, 10, 1, true, Math.PI / 2 - 2.1, 4.2);
      zen.scale(1, 1, 0.8).rotateZ(0.42);
      body.add(zen, P.maroon, { at: V(0.02, 0.34, 0), vary: 0 });
      body.add(new THREE.BoxGeometry(0.16, 0.08, 0.22), P.maroon, { at: V(0.17, 0.57, 0), vary: 0 });
    }
    body.add(new THREE.CylinderGeometry(0.048, 0.055, 0.1, 6), P.skin, { at: V(0, 0.64, 0), vary: 0 });
    this.chest.add(build(body));
    this.hips.add(this.chest);

    // ---- Head.
    const h = new Batch();
    if (jigme) {
      // Pointed hood; the face is a dark opening with two glowing eyes.
      const hood = new THREE.SphereGeometry(0.16, 10, 8).scale(1, 1.08, 1.02);
      h.add(hood, P.maroon, { at: V(0, 0.1, -0.01), vary: 0 });
      h.add(new THREE.ConeGeometry(0.1, 0.2, 8).rotateX(-0.5), P.maroon, { at: V(0, 0.26, -0.06), vary: 0 });
      h.add(new THREE.SphereGeometry(0.115, 10, 8).scale(0.95, 1, 0.5), '#24161a', { at: V(0, 0.08, 0.09), vary: 0 });
      this.head.add(build(h));
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6).scale(1, 1.3, 0.5), EYES);
        eye.position.set(sx * 0.042, 0.09, 0.145);
        this.head.add(eye);
      }
    } else {
      h.add(new THREE.IcosahedronGeometry(0.118, 2).scale(0.92, 1.06, 0.98), P.skin, { at: V(0, 0.1, 0), vary: 0 });
      h.add(new THREE.SphereGeometry(0.122, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(0.93, 1.06, 1), '#6e4a38', { at: V(0, 0.103, -0.006), vary: 0 });
      for (const sx of [-1, 1]) {
        h.add(new THREE.SphereGeometry(0.014, 6, 4), '#1b1411', { at: V(sx * 0.042, 0.112, 0.106), vary: 0 });
        h.add(new THREE.SphereGeometry(0.026, 6, 4).scale(0.6, 1, 0.6), P.skin, { at: V(sx * 0.112, 0.1, -0.005), vary: 0 });
      }
      h.add(new THREE.ConeGeometry(0.018, 0.04, 5).rotateX(Math.PI / 2), P.skin, { at: V(0, 0.085, 0.118), vary: 0 });
      this.head.add(build(h));
    }
    this.head.position.y = 0.66;
    this.chest.add(this.head);

    // ---- Arms: index 0 = right (-X), 1 = left (+X).
    for (const i of [0, 1]) {
      const sx = i === 0 ? -1 : 1;
      const sleeve = jigme ? P.maroon : i === 0 ? P.skin : P.maroon;
      const up = new Batch();
      up.add(limb(jigme ? 0.07 : 0.06, jigme ? 0.065 : 0.05, 0.3), sleeve, { vary: 0 });
      this.upper[i].add(build(up));
      this.upper[i].position.set(sx * 0.215, 0.56, 0);
      this.chest.add(this.upper[i]);
      const fo = new Batch();
      fo.add(limb(jigme ? 0.065 : 0.048, jigme ? 0.075 : 0.04, 0.24), sleeve, { vary: 0 });
      fo.add(new THREE.SphereGeometry(0.045, 8, 6), P.skin, { at: V(0, -0.28, 0.005), vary: 0 });
      this.fore[i].add(build(fo));
      this.fore[i].position.y = -0.3;
      this.upper[i].add(this.fore[i]);
    }

    // ---- Legs.
    for (const i of [0, 1]) {
      const sx = i === 0 ? -1 : 1;
      const legCol = jigme ? '#4a2b24' : P.maroonDeep;
      const th = new Batch();
      th.add(limb(0.08, 0.065, 0.45), legCol, { vary: 0 });
      this.thigh[i].add(build(th));
      this.thigh[i].position.set(sx * 0.09, -0.02, 0);
      this.hips.add(this.thigh[i]);
      const sh = new Batch();
      sh.add(limb(0.062, 0.052, 0.41), legCol, { vary: 0 });
      sh.add(new THREE.BoxGeometry(0.11, 0.07, 0.23), '#3b2418', { at: V(0, -0.425, 0.045), vary: 0 });
      this.shin[i].add(build(sh));
      this.shin[i].position.y = -0.45;
      this.thigh[i].add(this.shin[i]);
    }

    // ---- Robe skirt: Jigme's robe hem, or the monk's flared shamthab.
    const sk = new Batch();
    const len = jigme ? 0.5 : 0.86;
    const g = new THREE.CylinderGeometry(jigme ? 0.25 : 0.19, jigme ? 0.31 : 0.33, len, 12, 2, true).translate(0, -len / 2, 0);
    jitter(g, V(0.02, 0.008, 0.02), 11, (p) => p.y > -0.01);
    sk.add(g, jigme ? P.maroon : P.maroonDeep, { vary: 0 });
    const skirt = build(sk);
    this.skirt = skirt;
    skirt.position.y = jigme ? -0.04 : 0.06;
    this.hips.add(skirt);

    // ---- Jigme carries a hand prayer wheel in the right hand.
    if (jigme) {
      const hw = new THREE.Group();
      const handle = new Batch();
      handle.add(new THREE.CylinderGeometry(0.014, 0.018, 0.3, 6), '#6b4426', { at: V(0, 0.05, 0), vary: 0 });
      hw.add(build(handle));
      const drum = new Batch();
      drum.add(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 10), P.gold, { vary: 0 });
      drum.add(new THREE.CylinderGeometry(0.02, 0.06, 0.04, 10), P.gold, { at: V(0, 0.07, 0), vary: 0 });
      drum.add(new THREE.SphereGeometry(0.018, 6, 4), P.gold, { at: V(0, 0.1, 0), vary: 0 });
      // The small weight on its chain that keeps the wheel turning.
      drum.add(new THREE.CylinderGeometry(0.003, 0.003, 0.06, 3).rotateZ(Math.PI / 2), '#8a6a3a', { at: V(0.085, 0.02, 0), vary: 0 });
      drum.add(new THREE.SphereGeometry(0.016, 6, 4), P.gold, { at: V(0.12, 0.02, 0), vary: 0 });
      const drumMesh = build(drum, GOLD);
      drumMesh.position.y = 0.24;
      hw.add(drumMesh);
      hw.position.set(0, -0.29, 0.05);
      hw.rotation.x = 1.2; // cancels the bent forearm so the wheel stands upright
      this.fore[0].add(hw);
      this.handWheel = drumMesh;
    }

    this.root.scale.setScalar(kind === 'novice' ? 0.8 : 1);
  }

  /** speed in m/s; dt in s. */
  animate(dt: number, speed: number, reducedMotion: boolean) {
    this.time += dt;
    const moving = speed > 0.1 ? 1 : 0;
    // Fast blend so controls feel immediate (no anticipation).
    this.walkBlend += (moving - this.walkBlend) * Math.min(1, dt * 12);
    const wb = this.walkBlend;
    this.phase += dt * (3.4 + speed * 1.7) * (0.3 + 0.7 * wb);
    const s = Math.sin(this.phase);
    const c = Math.cos(this.phase);
    const run = Math.min(1, Math.max(0, (speed - 3.5) / 2.5));
    const amp = Math.min(0.85, 0.32 + speed * 0.08) * wb;

    this.thigh[1].rotation.x = -s * amp;
    this.thigh[0].rotation.x = s * amp;
    this.shin[1].rotation.x = (Math.max(0, c) * (1.3 + run * 0.6) + 0.08) * amp;
    this.shin[0].rotation.x = (Math.max(0, -c) * (1.3 + run * 0.6) + 0.08) * amp;

    const armAmp = amp * (0.75 + run * 0.3);
    const holding = this.handWheel ? 1 : 0;
    this.upper[1].rotation.x = s * armAmp;
    // The wheel hand stays forward and steady, so the wheel can turn.
    this.upper[0].rotation.x = (-s * armAmp * (1 - this.reach)) * (1 - holding * 0.7) - this.reach * 1.15 - holding * 0.35;
    this.upper[0].rotation.z = -0.08 - this.reach * 0.15;
    this.upper[1].rotation.z = 0.08;
    this.fore[1].rotation.x = -0.2 - Math.max(0, s) * armAmp * 0.6 - run * 0.6;
    this.fore[0].rotation.x = -0.2 - Math.max(0, -s) * armAmp * 0.6 * (1 - holding) - this.reach * 0.2 - holding * 0.9;

    const bob = reducedMotion ? 0 : Math.abs(c) * (0.04 + run * 0.04) * wb;
    this.hips.position.y = 0.92 - 0.03 * wb - run * 0.04 + bob;
    this.hips.rotation.y = s * 0.08 * wb;
    this.chest.rotation.y = -s * 0.12 * wb;
    this.chest.rotation.x = 0.04 * wb + run * 0.12 + (1 - wb) * Math.sin(this.time * 1.6) * 0.012;
    this.head.rotation.y = s * 0.05 * wb;
    if (this.skirt) {
      this.skirt.rotation.x = -s * 0.04 * wb;
      this.skirt.rotation.z = c * 0.03 * wb;
    }
    // Hand prayer wheel: always clockwise seen from above (rotation.y decreasing).
    if (this.handWheel) this.handWheel.rotation.y -= dt * (1.2 + speed * 1.6);
  }
}
