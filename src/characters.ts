import * as THREE from 'three';
import { Batch, FLAT, jitter } from './lowpoly';

type Kind = 'jigme' | 'monk' | 'novice';
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Downward limb segment: a tapered prism with its top at the origin. */
function limb(rTop: number, rBot: number, len: number, sides = 6) {
  return new THREE.CylinderGeometry(rTop, rBot, len, sides).translate(0, -len / 2, 0);
}

function build(b: Batch) {
  const m = b.build(FLAT, true);
  m.receiveShadow = false;
  return m;
}

/**
 * A low-poly figure with a simple joint hierarchy (hips, knees, shoulders, elbows, neck)
 * and procedural walk. The figure faces +Z; its right side is -X.
 * Placeholder until custom rigged models exist.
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
  private phase = Math.random() * 6;
  private walkBlend = 0;
  private time = Math.random() * 10;
  /** Right-arm reach (turning a wheel), 0..1. */
  reach = 0;

  constructor(kind: Kind) {
    const monk = kind !== 'jigme';
    const skin = '#b27c55';
    const pal = monk
      ? { torso: '#c8942a', legs: '#5c1813', shoe: '#3b2418', upperR: skin, upperL: '#5f1a14', fore: [skin, '#5f1a14'] }
      : { torso: '#3d6688', legs: '#4f6f99', shoe: '#ece8df', upperR: '#3d6688', upperL: '#3d6688', fore: ['#3d6688', '#3d6688'] };

    this.root.add(this.hips);
    this.hips.position.y = 0.92;

    // Pelvis and torso.
    const body = new Batch();
    body.add(new THREE.CylinderGeometry(0.17, 0.16, 0.2, 6), monk ? pal.legs : pal.legs, { at: V(0, 0.02, 0) });
    if (monk) {
      // Dhonka: sleeveless gold shirt with blue piping at the armholes.
      body.add(new THREE.CylinderGeometry(0.195, 0.165, 0.48, 6).scale(1, 1, 0.72), pal.torso, { at: V(0, 0.33, 0), vary: 0.05 });
      for (const sx of [-1, 1]) body.add(new THREE.TorusGeometry(0.075, 0.016, 3, 6).rotateY(Math.PI / 2), '#2c5c9e', { at: V(sx * 0.19, 0.5, 0) });
      // Zen: the maroon shawl, over the left shoulder and under the right arm.
      const zen = jitter(new THREE.CylinderGeometry(0.235, 0.215, 0.34, 7, 1, true, Math.PI / 2 - 2.1, 4.2), 0.012, 3);
      zen.scale(1, 1, 0.8).rotateZ(0.42);
      body.add(zen, '#661b15', { at: V(0.02, 0.34, 0), vary: 0.06 });
      body.add(new THREE.BoxGeometry(0.16, 0.08, 0.22), '#661b15', { at: V(0.17, 0.57, 0), vary: 0.05 });
    } else {
      // Open jacket over a light tee.
      body.add(new THREE.CylinderGeometry(0.205, 0.17, 0.5, 6).scale(1, 1, 0.7), pal.torso, { at: V(0, 0.34, 0), vary: 0.04 });
      body.add(new THREE.BoxGeometry(0.13, 0.4, 0.04), '#ece6da', { at: V(0, 0.36, 0.125) });
      body.add(new THREE.BoxGeometry(0.03, 0.42, 0.03), '#2a4560', { at: V(-0.07, 0.35, 0.14) });
      body.add(new THREE.BoxGeometry(0.03, 0.42, 0.03), '#2a4560', { at: V(0.07, 0.35, 0.14) });
      body.add(new THREE.CylinderGeometry(0.11, 0.15, 0.08, 6), '#2a4560', { at: V(0, 0.6, -0.01) }); // collar
    }
    body.add(new THREE.CylinderGeometry(0.048, 0.055, 0.1, 5), skin, { at: V(0, 0.64, 0) });
    this.chest.add(build(body));
    this.hips.add(this.chest);

    // Head with simple face.
    const h = new Batch();
    h.add(jitter(new THREE.IcosahedronGeometry(0.118, 1), 0.006, 2).scale(0.92, 1.06, 0.98), skin, { at: V(0, 0.1, 0), vary: 0.03 });
    for (const sx of [-1, 1]) {
      h.add(new THREE.BoxGeometry(0.02, 0.024, 0.012), '#1b1411', { at: V(sx * 0.042, 0.112, 0.108) });
      h.add(new THREE.BoxGeometry(0.04, 0.012, 0.012), monk ? '#4a3427' : '#1b1411', { at: V(sx * 0.044, 0.142, 0.106) });
      h.add(new THREE.BoxGeometry(0.03, 0.05, 0.03), skin, { at: V(sx * 0.112, 0.1, -0.005) });
    }
    h.add(new THREE.ConeGeometry(0.018, 0.04, 4).rotateX(Math.PI / 2), skin, { at: V(0, 0.085, 0.118) });
    h.add(new THREE.BoxGeometry(0.04, 0.008, 0.01), '#7a4532', { at: V(0, 0.048, 0.106) });
    if (monk) {
      // Close-shaved head.
      h.add(new THREE.SphereGeometry(0.122, 7, 4, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(0.93, 1.06, 1), '#8a5c42', { at: V(0, 0.103, -0.006), vary: 0.03 });
    } else {
      // Chunky low-poly hair with a side fringe.
      h.add(jitter(new THREE.IcosahedronGeometry(0.128, 0), 0.014, 8).scale(1.02, 0.8, 1.06), '#1c1512', { at: V(0, 0.16, -0.012), vary: 0.06 });
      h.add(new THREE.BoxGeometry(0.17, 0.05, 0.06).rotateZ(-0.25), '#1c1512', { at: V(0.02, 0.19, 0.08), vary: 0.06 });
      h.add(new THREE.BoxGeometry(0.2, 0.12, 0.08), '#1c1512', { at: V(0, 0.12, -0.08), vary: 0.06 });
    }
    this.head.add(build(h));
    this.head.position.y = 0.66;
    this.chest.add(this.head);

    // Arms: index 0 = right (-X), 1 = left (+X).
    for (const i of [0, 1]) {
      const sx = i === 0 ? -1 : 1;
      const up = new Batch();
      up.add(limb(0.06, 0.05, 0.3), i === 0 ? pal.upperR : pal.upperL, { vary: 0.04 });
      if (monk && i === 1) up.add(limb(0.085, 0.075, 0.26, 6), '#661b15', { vary: 0.05 }); // shawl over the left arm
      this.upper[i].add(build(up));
      this.upper[i].position.set(sx * 0.225, 0.56, 0);
      this.chest.add(this.upper[i]);
      const fo = new Batch();
      fo.add(limb(0.048, 0.04, 0.26), pal.fore[i], { vary: 0.04 });
      fo.add(jitter(new THREE.IcosahedronGeometry(0.048, 0), 0.005, i), skin, { at: V(0, -0.29, 0.005) });
      this.fore[i].add(build(fo));
      this.fore[i].position.y = -0.3;
      this.upper[i].add(this.fore[i]);
    }

    // Legs.
    for (const i of [0, 1]) {
      const sx = i === 0 ? -1 : 1;
      const th = new Batch();
      th.add(limb(0.08, 0.065, 0.45), pal.legs, { vary: 0.04 });
      this.thigh[i].add(build(th));
      this.thigh[i].position.set(sx * 0.09, -0.02, 0);
      this.hips.add(this.thigh[i]);
      const sh = new Batch();
      sh.add(limb(0.062, 0.05, 0.41), pal.legs, { vary: 0.04 });
      sh.add(new THREE.BoxGeometry(0.11, 0.07, 0.24), pal.shoe, { at: V(0, -0.425, 0.045), vary: 0.03 });
      if (!monk) sh.add(new THREE.BoxGeometry(0.115, 0.025, 0.25), '#8d8a84', { at: V(0, -0.455, 0.045) }); // sole
      this.shin[i].add(build(sh));
      this.shin[i].position.y = -0.45;
      this.thigh[i].add(this.shin[i]);
    }

    if (monk) {
      // Shamthab: the pleated lower robe, flaring to the ankles.
      const sk = new Batch();
      const g = new THREE.CylinderGeometry(0.19, 0.33, 0.86, 9, 2, true).translate(0, -0.43, 0);
      jitter(g, V(0.025, 0.01, 0.025), 11, (p) => p.y > -0.01);
      sk.add(g, '#5c1813', { vary: 0.07 });
      sk.add(new THREE.CylinderGeometry(0.2, 0.19, 0.1, 9), '#661b15', { at: V(0, -0.02, 0) });
      const skirt = build(sk);
      this.skirt = skirt;
      skirt.position.y = 0.06;
      this.hips.add(skirt);
    }
    this.root.scale.setScalar(kind === 'novice' ? 0.8 : 1);
  }

  /** speed in m/s; dt in s. */
  animate(dt: number, speed: number, reducedMotion: boolean) {
    this.time += dt;
    const moving = speed > 0.1 ? 1 : 0;
    this.walkBlend += (moving - this.walkBlend) * Math.min(1, dt * 8);
    const wb = this.walkBlend;
    this.phase += dt * (3.4 + speed * 1.7) * (0.3 + 0.7 * wb);
    const s = Math.sin(this.phase);
    const c = Math.cos(this.phase);
    const amp = Math.min(0.75, 0.32 + speed * 0.08) * wb;

    // Legs: thighs swing, knees bend during the forward swing.
    this.thigh[1].rotation.x = -s * amp;
    this.thigh[0].rotation.x = s * amp;
    this.shin[1].rotation.x = (Math.max(0, c) * 1.3 + 0.08) * amp;
    this.shin[0].rotation.x = (Math.max(0, -c) * 1.3 + 0.08) * amp;

    // Arms swing opposite to legs, elbows slightly bent.
    const armAmp = amp * 0.75;
    this.upper[1].rotation.x = s * armAmp;
    this.upper[0].rotation.x = -s * armAmp * (1 - this.reach) - this.reach * 1.15;
    this.upper[0].rotation.z = -0.08 - this.reach * 0.15;
    this.upper[1].rotation.z = 0.08;
    this.fore[1].rotation.x = -0.2 - Math.max(0, s) * armAmp * 0.6;
    this.fore[0].rotation.x = -0.2 - Math.max(0, -s) * armAmp * 0.6 - this.reach * 0.2;

    // Body: bob, a little twist, breathing at rest.
    const bob = reducedMotion ? 0 : Math.abs(c) * 0.04 * wb;
    this.hips.position.y = 0.92 - 0.03 * wb + bob;
    this.hips.rotation.y = s * 0.08 * wb;
    this.chest.rotation.y = -s * 0.12 * wb;
    this.chest.rotation.x = 0.04 * wb + (1 - wb) * Math.sin(this.time * 1.6) * 0.012;
    this.head.rotation.y = s * 0.05 * wb;
    if (this.skirt) {
      this.skirt.rotation.x = -s * 0.04 * wb;
      this.skirt.rotation.z = c * 0.03 * wb;
    }
  }
}
