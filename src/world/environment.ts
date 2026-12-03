import * as THREE from 'three';
import { SUN_DIR } from '../atmosphere';
import { KORA_RADIUS, KORA_WIDTH, WALL_RADIUS } from '../layout';
import { instanceModel, type Models } from '../assets';
import type { Obstacle } from './monastery';
import type { Physics } from '../physics';
import { Batch, COLORS, FLAT, fbm, jitter, noise2, ridged, rng, taperedBox } from '../lowpoly';

export { SUN_DIR };

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Terrain height. Flat inside the monastery wall, rising to foothills and snowy ranges. */
export function terrainHeight(x: number, z: number) {
  const r = Math.hypot(x, z);
  const flat = WALL_RADIUS + 3;
  if (r < flat) return r < WALL_RADIUS - 2 ? noise2(x * 0.3, z * 0.3) * 0.04 : 0;
  const foot = smooth(flat, flat + 45, r) * (3 + 26 * smooth(flat + 25, 400, r)) * (0.7 + 0.6 * fbm(x * 0.006 + 11, z * 0.006));
  const m = smooth(400, 840, r);
  const peaks = m * (ridged(x * 0.0017 + 3.1, z * 0.0017 - 7.3) * 400 + fbm(x * 0.008, z * 0.008, 3) * 40);
  return foot + peaks;
}

// ---------------------------------------------------------------- Sky, light, clouds

export function buildClouds(scene: THREE.Scene) {
  const r = rng(77);
  const group = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#f3e3f0', emissiveIntensity: 0.55, fog: false });
  for (let c = 0; c < 14; c++) {
    const b = new Batch();
    const puffs = 4 + Math.floor(r() * 5);
    for (let i = 0; i < puffs; i++) {
      const s = 30 + r() * 40;
      const g = jitter(new THREE.IcosahedronGeometry(1, 1), 0.12, c * 10 + i);
      g.scale(s * (1.2 + r() * 0.6), s * 0.55, s);
      b.add(g, '#ffffff', { vary: 0.0, at: new THREE.Vector3((i - puffs / 2) * 38 + r() * 20, r() * 14, (r() - 0.5) * 40) });
    }
    const mesh = b.build(mat, false);
    const t = r() * Math.PI * 2;
    const d = 900 + r() * 900;
    mesh.position.set(Math.cos(t) * d, 330 + r() * 260, Math.sin(t) * d);
    mesh.lookAt(0, mesh.position.y, 0);
    group.add(mesh);
  }
  scene.add(group);
  return {
    update(dt: number) {
      group.rotation.y += dt * 0.004;
    },
  };
}

export function buildLights(scene: THREE.Scene) {
  // Cool blue-violet sky fill, green-tinted bounce from the grass.
  const hemi = new THREE.HemisphereLight('#8f9ae0', '#4a8a52', 1.05);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffdcb4', 3.2);
  sun.position.copy(SUN_DIR).multiplyScalar(80);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const s = 36;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 220 });
  sun.shadow.radius = 4; // soft PCF edges
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  return sun;
}

// ---------------------------------------------------------------- Terrain

export function buildTerrain(scene: THREE.Scene, physics: Physics) {
  const radii: number[] = [0, 3];
  while (radii[radii.length - 1] < WALL_RADIUS + 4) radii.push(radii[radii.length - 1] + 2.5);
  while (radii[radii.length - 1] < 170) radii.push(radii[radii.length - 1] + 5);
  while (radii[radii.length - 1] < 1700) radii.push(radii[radii.length - 1] * 1.075);
  const seg = 260;
  const verts: number[] = [];
  const P = (ri: number, si: number) => {
    const rr = radii[ri];
    // Offset alternate rings by half a segment so the triangles don't line up radially.
    const t = ((si + (ri % 2) * 0.5) / seg) * Math.PI * 2;
    const wob = ri > 2 ? noise2((si % seg) * 0.9, ri * 0.7) * Math.min(rr * 0.012, 6) : 0;
    const x = Math.cos(t) * (rr + wob);
    const z = Math.sin(t) * (rr + wob);
    return [x, terrainHeight(x, z), z];
  };
  for (let ri = 0; ri < radii.length - 1; ri++) {
    for (let si = 0; si < seg; si++) {
      const a = P(ri, si);
      const b = P(ri, si + 1);
      const c = P(ri + 1, si);
      const d = P(ri + 1, si + 1);
      if (ri % 2 === 0) verts.push(...a, ...d, ...c, ...a, ...b, ...d);
      else verts.push(...a, ...b, ...c, ...b, ...d, ...c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));

  const valleyA = new THREE.Color('#5aab59');
  const valleyB = new THREE.Color('#67b95a');
  const valleyDry = new THREE.Color('#4f9c5c');
  const grassHi = new THREE.Color('#3f8f72');
  const rockLo = new THREE.Color('#535ea4');
  const rockHi = new THREE.Color('#5e69ae');
  const snow = new THREE.Color(COLORS.snow);
  const tmp = new THREE.Color();
  const b = new Batch();
  b.add(
    geo,
    (c, n, r) => {
      const rad = Math.hypot(c.x, c.z);
      if (rad < WALL_RADIUS + 2) {
        const k = fbm(c.x * 0.035, c.z * 0.035) * 0.5 + 0.5;
        tmp.copy(valleyA).lerp(valleyB, smooth(0.35, 0.75, k));
        if (fbm(c.x * 0.08 + 9, c.z * 0.08) > 0.32) tmp.lerp(valleyDry, 0.5);
        return tmp;
      }
      const h = c.y;
      const snowLine = 215 + fbm(c.x * 0.006, c.z * 0.006) * 45;
      if (h > snowLine && n.y > 0.3 + r() * 0.12) return tmp.copy(snow).offsetHSL(0.58, 0.12, -r() * 0.05);
      if (n.y < 0.72 || h > snowLine + 30) return tmp.copy(rockLo).lerp(rockHi, Math.min(1, h / 200));
      tmp.copy(valleyA).lerp(grassHi, Math.min(1, h / 90));
      if (fbm(c.x * 0.02, c.z * 0.02) > 0.2) tmp.lerp(valleyDry, 0.5);
      return tmp;
    },
    { vary: 0.05 },
  );
  const terrain = b.build(FLAT, false);
  terrain.receiveShadow = true;
  scene.add(terrain);
  physics.box(new THREE.Vector3(0, -0.5, 0), new THREE.Vector3(2 * WALL_RADIUS + 40, 1, 2 * WALL_RADIUS + 40));

  // The kora path: packed earth, worn lighter along the middle, edged with stones.
  const pb = new Batch();
  const path = new THREE.RingGeometry(KORA_RADIUS - KORA_WIDTH / 2 - 0.3, KORA_RADIUS + KORA_WIDTH / 2 + 0.3, 260, 3);
  path.rotateX(-Math.PI / 2);
  jitter(path, new THREE.Vector3(0.18, 0, 0.18), 3);
  const dirt = new THREE.Color('#b3a77c');
  const worn = new THREE.Color('#c2b487');
  pb.add(path, (c) => tmp.copy(dirt).lerp(worn, 1 - Math.min(1, Math.abs(Math.hypot(c.x, c.z) - KORA_RADIUS) / 1.6)), { vary: 0.05, at: new THREE.Vector3(0, 0.05, 0) });
  const pathMesh = pb.build(FLAT.clone(), false);
  (pathMesh.material as THREE.MeshStandardMaterial).polygonOffset = true;
  (pathMesh.material as THREE.MeshStandardMaterial).polygonOffsetFactor = -2;
  scene.add(pathMesh);
}

// ---------------------------------------------------------------- Scatter: grass, rocks, trees

type Rand = () => number;

/** Is (x, z) inside the wall and clear of buildings, the path and the temple? */
function clearInside(x: number, z: number, obstacles: Obstacle[], margin = 0) {
  const r = Math.hypot(x, z);
  if (r > WALL_RADIUS - 1.8 || r < 15) return false;
  if (Math.abs(r - KORA_RADIUS) < KORA_WIDTH / 2 + 0.6) return false;
  for (const o of obstacles) if ((x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + margin) ** 2) return false;
  return true;
}

function instanced(geo: THREE.BufferGeometry, count: number, shadows: boolean, mat: THREE.Material = FLAT) {
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  return mesh;
}

/** Instancer for the recolored nature pack: models by name, sized in meters. */
function naturePlacer(models: Models) {
  const lists = new Map<string, THREE.Matrix4[]>();
  const sizes = new Map<string, THREE.Vector3>();
  for (const child of models.nature.scene.children) {
    sizes.set(child.name, new THREE.Box3().setFromObject(child).getSize(new THREE.Vector3()));
  }
  const q = new THREE.Quaternion();
  return {
    /** Place `name` at (x, z) so its height is `height` m (uniform scale), returns the scale used. */
    add(name: string, x: number, z: number, height: number, r: Rand, tilt = 0) {
      const size = sizes.get(name)!;
      const sc = height / Math.max(size.y, 0.01);
      // Poplars grow tall and narrow; the pack's birches are too round for them.
      const wide = name.startsWith('poplar') ? 0.62 : 1;
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x, terrainHeight(x, z) - 0.05, z),
        q.setFromEuler(new THREE.Euler((r() - 0.5) * tilt, r() * Math.PI * 2, (r() - 0.5) * tilt)),
        new THREE.Vector3(sc * wide * (0.9 + r() * 0.2), sc, sc * wide * (0.9 + r() * 0.2)),
      );
      if (!lists.has(name)) lists.set(name, []);
      lists.get(name)!.push(m);
      return { sc, size };
    },
    build(scene: THREE.Scene, noShadow: (name: string) => boolean) {
      for (const [name, mats] of lists) {
        const src = models.nature.scene.getObjectByName(name)!;
        // Each asset sits at the origin of its own root, so instance it relative to that root.
        // (Its node transform is the meshopt dequantization, so keep it as is.)
        const holder = new THREE.Group().add(src.clone(true));
        scene.add(instanceModel(holder, mats, { shadows: !noShadow(name) }));
      }
    },
  };
}

export function buildScatter(scene: THREE.Scene, physics: Physics, models: Models, obstacles: Obstacle[]) {
  const r = rng(2024);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const e = new THREE.Euler();
  const col = new THREE.Color();
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const nature = naturePlacer(models);
  const outside = (dMin: number, dMax: number, pow = 1.4) => {
    const t = r() * Math.PI * 2;
    const d = dMin + Math.pow(r(), pow) * (dMax - dMin);
    return [Math.cos(t) * d, Math.sin(t) * d];
  };
  const W = WALL_RADIUS;

  // Grass tufts: three bent blades, dense and cheap.
  const tb = new Batch();
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.ConeGeometry(0.045, 0.42, 3);
    blade.translate(0, 0.21, 0);
    blade.rotateZ((i - 1.5) * 0.35);
    blade.rotateY(i * 1.7);
    tb.add(blade, '#ffffff', { vary: 0.1 });
  }
  const tuftGeo = tb.build().geometry;
  const grassColors = ['#4f9f56', '#5fb05c', '#3f9a6c', '#6cbf62', '#2f8a78'];
  const tuftsIn: THREE.Matrix4[] = [];
  let tries = 0;
  while (tuftsIn.length < 6500 && tries++ < 60000) {
    const x = (r() - 0.5) * 2 * W;
    const z = (r() - 0.5) * 2 * W;
    const rr = Math.hypot(x, z);
    // Thick along both edges of the kora, patchy elsewhere.
    const edge = Math.abs(rr - KORA_RADIUS) - KORA_WIDTH / 2;
    const nearPath = edge > 0.1 && edge < 1.4;
    if (!nearPath && !clearInside(x, z, obstacles)) continue;
    if (nearPath && rr < KORA_RADIUS && !clearInside(x * 0.97, z * 0.97, obstacles)) continue;
    if (rr > W - 1.8) continue;
    if (fbm(x * 0.06, z * 0.06) < -0.15 && !nearPath) continue;
    const sc = 0.7 + r() * 0.9;
    tuftsIn.push(m.compose(p.set(x, 0, z), q.setFromEuler(e.set(0, r() * 6, 0)), s.set(sc, sc * (0.8 + r() * 0.6), sc)).clone());
  }
  while (tuftsIn.length < 10000) {
    const [x, z] = outside(W + 3, W + 120, 1.5);
    const sc = 1 + r() * 1.4;
    tuftsIn.push(m.compose(p.set(x, terrainHeight(x, z) - 0.05, z), q.setFromEuler(e.set(0, r() * 6, 0)), s.set(sc, sc, sc)).clone());
  }
  const tufts = instanced(tuftGeo, tuftsIn.length, false);
  tuftsIn.forEach((mm, i) => {
    tufts.setMatrixAt(i, mm);
    tufts.setColorAt(i, col.set(pick(grassColors)));
  });
  scene.add(tufts);

  // Small stones edging both sides of the kora.
  const rockGeo = new Batch();
  rockGeo.add(jitter(new THREE.IcosahedronGeometry(1, 0), 0.22, 5), '#ffffff', { vary: 0.12 });
  const edging: { x: number; z: number; sc: number }[] = [];
  const nEdge = 640;
  for (let i = 0; i < nEdge; i++) {
    const t = (i / nEdge) * Math.PI * 2 + r() * 0.006;
    const side = i % 2 ? 1 : -1;
    const rad = KORA_RADIUS + side * (KORA_WIDTH / 2 + 0.25 + r() * 0.2);
    const x = Math.cos(t) * rad;
    const z = Math.sin(t) * rad;
    if (side < 0 && !clearInside(x * 0.985, z * 0.985, obstacles)) continue;
    if (side > 0 && Math.abs(Math.sin(2 * t)) < 0.07) continue; // gate approaches
    edging.push({ x, z, sc: 0.1 + r() * 0.12 });
  }
  const edgeMesh = instanced(rockGeo.build().geometry, edging.length, false);
  const rockCols = ['#6b72a8', '#7a80b4', '#5d6499', '#8a8fbd'];
  edging.forEach((k, i) => {
    edgeMesh.setMatrixAt(i, m.compose(p.set(k.x, k.sc * 0.2, k.z), q.setFromEuler(e.set(r() * 3, r() * 3, r() * 3)), s.set(k.sc * (1 + r() * 0.5), k.sc * (0.5 + r() * 0.4), k.sc)));
    edgeMesh.setColorAt(i, col.set(rockCols[i % rockCols.length]));
  });
  scene.add(edgeMesh);

  // ---- Nature pack (CC0, recolored in Blender).
  const junipers = ['juniper_1', 'juniper_2', 'juniper_3', 'juniper_4'];
  const poplars = ['poplar_1', 'poplar_2', 'poplar_3'];
  const rounds = ['tree_round_1', 'tree_round_2'];
  const rocks = ['rock_1', 'rock_2', 'rock_3', 'rock_4', 'rock_5', 'rock_6', 'rock_moss_1'];
  const bushes = ['bush_1', 'bush_2', 'bush_berries'];
  const ground = ['grass_1', 'grass_2', 'grass_short', 'grass_short', 'plant_1', 'flowers'];

  // Groves outside the wall: poplars along the valley floor, junipers on the slopes.
  const groves: [number, number, 'poplar' | 'juniper' | 'mixed'][] = [
    [100, 25, 'poplar'], [96, 120, 'mixed'], [118, 200, 'juniper'], [104, 290, 'poplar'], [150, 330, 'juniper'],
    [175, 60, 'juniper'], [140, 160, 'mixed'], [112, 245, 'mixed'], [92, 340, 'poplar'], [200, 220, 'juniper'],
  ];
  for (const [d, a, kind] of groves) {
    const cx = Math.cos((a * Math.PI) / 180) * d;
    const cz = Math.sin((a * Math.PI) / 180) * d;
    const n = 7 + Math.floor(r() * 8);
    for (let i = 0; i < n; i++) {
      const x = cx + (r() - 0.5) * 26;
      const z = cz + (r() - 0.5) * 26;
      if (Math.hypot(x, z) < W + 6) continue;
      const k = kind === 'mixed' ? pick(['poplar', 'juniper', 'round'] as const) : kind;
      if (k === 'poplar') nature.add(pick(poplars), x, z, 11 + r() * 5, r);
      else if (k === 'juniper') nature.add(pick(junipers), x, z, 7 + r() * 5, r);
      else nature.add(pick(rounds), x, z, 7 + r() * 3, r);
    }
  }
  // Lone trees scattered on the slopes.
  for (let i = 0; i < 40; i++) {
    const [x, z] = outside(W + 10, W + 170);
    nature.add(pick([...junipers, ...junipers, ...rounds]), x, z, 6 + r() * 6, r);
  }
  // A few trees in the courtyard: poplars and junipers in small clumps.
  let placed = 0;
  tries = 0;
  while (placed < 16 && tries++ < 2000) {
    const t = r() * Math.PI * 2;
    const d = 20 + r() * 42;
    const x = Math.cos(t) * d;
    const z = Math.sin(t) * d;
    if (!clearInside(x, z, obstacles, 2.5)) continue;
    const poplar = r() < 0.55;
    const h = poplar ? 10 + r() * 4 : 6 + r() * 3;
    nature.add(pick(poplar ? poplars : junipers), x, z, h, r);
    physics.cylinder(new THREE.Vector3(x, 1.5, z), poplar ? 0.35 : 0.5, 3);
    obstacles.push({ x, z, r: 2 });
    placed++;
  }

  // Rocks: small ones in the courtyard, boulders outside.
  for (let i = 0; i < 30; i++) {
    const x = (r() - 0.5) * 2 * W;
    const z = (r() - 0.5) * 2 * W;
    if (!clearInside(x, z, obstacles, 0.5)) continue;
    nature.add(pick(rocks), x, z, 0.3 + r() * 0.5, r, 0.4);
  }
  for (let i = 0; i < 220; i++) {
    const [x, z] = outside(W + 5, W + 160, 1.3);
    const d = Math.hypot(x, z);
    nature.add(pick(rocks), x, z, 0.5 + Math.pow(r(), 2) * (d > W + 40 ? 6 : 2.5), r, 0.5);
  }

  // Bushes and low plants.
  for (let i = 0; i < 26; i++) {
    const x = (r() - 0.5) * 2 * W;
    const z = (r() - 0.5) * 2 * W;
    if (!clearInside(x, z, obstacles, 1)) continue;
    nature.add(pick(bushes), x, z, 0.9 + r() * 0.6, r);
  }
  for (let i = 0; i < 110; i++) {
    const [x, z] = outside(W + 4, W + 140);
    nature.add(pick(bushes), x, z, 1.1 + r() * 1.2, r);
  }
  for (let i = 0; i < 700; i++) {
    const x = (r() - 0.5) * 2 * W;
    const z = (r() - 0.5) * 2 * W;
    if (!clearInside(x, z, obstacles)) continue;
    nature.add(pick(ground), x, z, 0.35 + r() * 0.35, r);
  }
  for (let i = 0; i < 500; i++) {
    const [x, z] = outside(W + 3, W + 100);
    nature.add(pick(ground), x, z, 0.5 + r() * 0.4, r);
  }
  // A stump and a couple of logs near the residences' woodpiles.
  for (let i = 0; i < 6; i++) {
    const [x, z] = outside(W + 6, W + 40);
    nature.add(i % 2 ? 'stump' : 'log', x, z, 0.5, r);
  }

  nature.build(scene, (n) => n.startsWith('grass') || n === 'plant_1' || n === 'flowers');
}

// ---------------------------------------------------------------- Architecture details shared with the lamp hall

/** Painted beam-ends, a colorful band under Tibetan eaves and door canopies. */
export function beamEnds(b: Batch, length: number, at: THREE.Vector3, rotY = 0, size = 0.14) {
  const n = Math.floor(length / (size * 1.8));
  const cols = [COLORS.red, COLORS.green, COLORS.blue];
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * size * 1.8;
    const g = new THREE.BoxGeometry(size, size, size * 1.6);
    const v = new THREE.Vector3(x, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    b.add(g, cols[i % cols.length], { rotY, at: at.clone().add(v), vary: 0.04 });
  }
}

/** Striped fabric valance (shambu) that hangs above Tibetan doors and windows. */
export function shambu(b: Batch, width: number, at: THREE.Vector3, rotY = 0) {
  const n = Math.max(3, Math.round(width / 0.16));
  const cols = [COLORS.whitewash, COLORS.red, COLORS.blue];
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * (width / n);
    const g = new THREE.BoxGeometry(width / n, 0.28 + (i % 2) * 0.05, 0.04);
    g.translate(0, -0.14, 0);
    const v = new THREE.Vector3(x, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    b.add(g, cols[Math.floor(i / 1) % cols.length], { rotY, at: at.clone().add(v), vary: 0.03 });
  }
}

/** Black trapezoid window frame with a dark pane, facing +Z before rotation. */
export function window_(b: Batch, at: THREE.Vector3, rotY = 0, w = 0.7, h = 0.9) {
  const frame = taperedBox(w + 0.5, h + 0.3, 0.06, 0.16, { x: true, z: false });
  frame.rotateX(Math.PI); // wider at the bottom
  b.add(frame, COLORS.frame, { rotY, at, vary: 0 });
  const pane = new THREE.BoxGeometry(w, h, 0.07);
  b.add(pane, '#2a2230', { rotY, at, vary: 0 });
  const lintel = new THREE.BoxGeometry(w + 0.7, 0.1, 0.18);
  b.add(lintel, COLORS.woodDark, { rotY, at: at.clone().add(new THREE.Vector3(0, h / 2 + 0.2, 0)) });
  shambu(b, w + 0.5, at.clone().add(new THREE.Vector3(0, h / 2 + 0.15, 0).add(new THREE.Vector3(0, 0, 0.06).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY))), rotY);
}
