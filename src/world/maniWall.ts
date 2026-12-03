import * as THREE from 'three';
import { maniStoneTexture } from '../textures';
import { KORA_RADIUS, KORA_WIDTH, MANI_FROM, MANI_TO, onKora } from '../layout';
import type { Physics } from '../physics';
import { jitter } from '../lowpoly';

function rand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1103515245 + 12345) >>> 0;
    return s / 4294967296;
  };
}

/**
 * A low mani wall on the inner edge of the kora (so it stays on the walker's right),
 * faced with carved, painted mani stones.
 * Returns points along the wall that can be inspected.
 */
export function buildManiWall(scene: THREE.Scene, physics: Physics) {
  const r = rand(108);
  const radius = KORA_RADIUS - KORA_WIDTH / 2 - 0.7;
  const height = 0.95;
  const thick = 1.1;
  const span = MANI_TO - MANI_FROM;
  const arcLen = span * radius;

  // Wall core: dry-stone courses as small jittered boxes, instanced.
  const blockGeo = jitter(new THREE.BoxGeometry(1, 1, 1, 1, 1, 1), 0.06, 4);
  const blockMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true });
  const courses = 4;
  const perCourse = Math.ceil(arcLen / 0.75);
  const blocks = new THREE.InstancedMesh(blockGeo, blockMat, courses * perCourse);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const tint = new THREE.Color();
  let k = 0;
  for (let c = 0; c < courses; c++) {
    for (let i = 0; i < perCourse; i++) {
      const t = MANI_FROM + ((i + (c % 2) * 0.5 + 0.5) / perCourse) * span;
      if (t > MANI_TO) continue;
      const p = onKora(t, radius, (c + 0.5) * (height / courses));
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -t + (r() - 0.5) * 0.08);
      s.set(thick * (0.9 + r() * 0.15), (height / courses) * (0.92 + r() * 0.1), 0.72 + r() * 0.1);
      m.compose(p, q, s);
      blocks.setMatrixAt(k, m);
      blocks.setColorAt(k, tint.set('#a39a88').offsetHSL(0, 0, (r() - 0.5) * 0.12));
      k++;
    }
  }
  blocks.count = k;
  blocks.castShadow = blocks.receiveShadow = true;
  scene.add(blocks);

  // Colliders along the arc.
  const segs = Math.ceil(arcLen / 3);
  for (let i = 0; i < segs; i++) {
    const t = MANI_FROM + ((i + 0.5) / segs) * span;
    physics.box(onKora(t, radius, 0.7), new THREE.Vector3(thick + 0.6, 1.4, (arcLen / segs) * 1.02), -t);
  }

  // Carved stones leaning on the path side.
  const textures = [0, 1, 2, 3, 4].map((v) => maniStoneTexture(v));
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#8b8577', roughness: 1, flatShading: true });
  const faceMats = textures.map((map) => new THREE.MeshStandardMaterial({ map, roughness: 0.9 }));
  const stones: THREE.Vector3[] = [];
  const count = Math.floor(arcLen / 0.85);
  for (let i = 0; i < count; i++) {
    const t = MANI_FROM + ((i + 0.5) / count) * span;
    const w = 0.66 + r() * 0.08;
    const h = 0.3 + r() * 0.06;
    const g = new THREE.Group();
    const slab = new THREE.Mesh(jitter(new THREE.BoxGeometry(w, h, 0.09), new THREE.Vector3(0.03, 0.03, 0.01), i), stoneMat);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.96, h * 0.92), faceMats[i % faceMats.length]);
    face.position.z = 0.047;
    slab.castShadow = true;
    g.add(slab, face);
    const row = i % 2;
    const p = onKora(t, radius + thick / 2 + 0.06, 0.25 + row * 0.38);
    g.position.copy(p);
    const out = p.clone().setY(0).normalize();
    g.rotation.y = Math.atan2(out.x, out.z) + (r() - 0.5) * 0.1;
    g.rotateX(-0.22 - r() * 0.08);
    scene.add(g);
    stones.push(p.clone().setY(0.6));
  }

  // A few loose stones and pebbles piled on top, as pilgrims add them.
  const pebbleGeo = jitter(new THREE.IcosahedronGeometry(0.12, 0), 0.03, 6);
  const pebbles = new THREE.InstancedMesh(pebbleGeo, stoneMat, 70);
  for (let i = 0; i < 70; i++) {
    const t = MANI_FROM + r() * span;
    const p = onKora(t, radius + (r() - 0.5) * 0.6, height + 0.06);
    q.setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3));
    s.setScalar(0.6 + r() * 0.9).setY(0.5 + r() * 0.3);
    m.compose(p, q, s);
    pebbles.setMatrixAt(i, m);
  }
  pebbles.castShadow = true;
  scene.add(pebbles);

  return { stones, from: MANI_FROM, to: MANI_TO, radius };
}
