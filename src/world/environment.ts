import * as THREE from 'three';
import { KORA_RADIUS, KORA_WIDTH, LAMP_HALL, MANI_FROM, MANI_TO, WALL_RADIUS, WHEEL_ANGLES } from '../layout';
import type { Physics } from '../physics';
import { Batch, COLORS, FLAT, FLAT_GOLD, fbm, jitter, noise2, ridged, rng, taperedBox } from '../lowpoly';

export const SUN_DIR = new THREE.Vector3(-0.6, 0.3, 0.55).normalize(); // low, from the south-west
const HORIZON = new THREE.Color('#f1d6b0');
const ZENITH = new THREE.Color('#5d93cc');
const FOG = new THREE.Color('#dcd3cb');

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Terrain height. Flat inside the monastery wall, rising to foothills and snowy ranges. */
export function terrainHeight(x: number, z: number) {
  const r = Math.hypot(x, z);
  if (r < 49) return r < 44 ? noise2(x * 0.3, z * 0.3) * 0.04 : 0;
  const foot = smooth(49, 90, r) * (3 + 26 * smooth(70, 380, r)) * (0.7 + 0.6 * fbm(x * 0.006 + 11, z * 0.006));
  const m = smooth(380, 820, r);
  const peaks = m * (ridged(x * 0.0017 + 3.1, z * 0.0017 - 7.3) * 400 + fbm(x * 0.008, z * 0.008, 3) * 40);
  return foot + peaks;
}

// ---------------------------------------------------------------- Sky, light, clouds

export function buildSky(scene: THREE.Scene) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uHorizon: { value: HORIZON }, uZenith: { value: ZENITH }, uSun: { value: SUN_DIR } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uHorizon; uniform vec3 uZenith; uniform vec3 uSun;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        float sunSide = dot(normalize(d.xz + 1e-4), normalize(uSun.xz)) * 0.5 + 0.5;
        vec3 horizon = mix(vec3(0.84, 0.80, 0.86), uHorizon, sunSide);   // lavender away from the sun
        vec3 col = mix(horizon, uZenith, pow(h, 0.5));
        float s = max(dot(d, uSun), 0.0);
        col += vec3(1.0, 0.75, 0.45) * (pow(s, 8.0) * 0.45);
        col = mix(col, vec3(1.0, 0.96, 0.85), smoothstep(0.9985, 0.9993, s));
        if (d.y < 0.0) col = horizon;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), mat);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  scene.add(sky);
  scene.fog = new THREE.Fog(FOG, 180, 2300);
  scene.background = HORIZON.clone();
}

export function buildClouds(scene: THREE.Scene) {
  const r = rng(77);
  const group = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: '#ffe6c8', emissiveIntensity: 0.28, fog: false });
  for (let c = 0; c < 14; c++) {
    const b = new Batch();
    const puffs = 4 + Math.floor(r() * 5);
    for (let i = 0; i < puffs; i++) {
      const s = 30 + r() * 40;
      const g = jitter(new THREE.IcosahedronGeometry(1, 1), 0.12, c * 10 + i);
      g.scale(s * (1.2 + r() * 0.6), s * 0.55, s);
      b.add(g, '#ffffff', { vary: 0.03, at: new THREE.Vector3((i - puffs / 2) * 38 + r() * 20, r() * 14, (r() - 0.5) * 40) });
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
  const hemi = new THREE.HemisphereLight('#a9c8ec', '#b08d5e', 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffcf8f', 3.3);
  sun.position.copy(SUN_DIR).multiplyScalar(80);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const s = 36;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 220 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  return sun;
}

// ---------------------------------------------------------------- Terrain

export function buildTerrain(scene: THREE.Scene, physics: Physics) {
  const radii: number[] = [0, 3];
  while (radii[radii.length - 1] < 50) radii.push(radii[radii.length - 1] + 2);
  while (radii[radii.length - 1] < 130) radii.push(radii[radii.length - 1] + 5);
  while (radii[radii.length - 1] < 1700) radii.push(radii[radii.length - 1] * 1.075);
  const seg = 220;
  const verts: number[] = [];
  const P = (ri: number, si: number) => {
    const rr = radii[ri];
    // Offset alternate rings by half a segment so the triangles don't line up radially.
    const t = ((si + (ri % 2) * 0.5) / seg) * Math.PI * 2;
    const wob = ri > 2 ? noise2(si * 0.9, ri * 0.7) * Math.min(rr * 0.012, 6) : 0;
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

  const valleyA = new THREE.Color('#c9b267');
  const valleyB = new THREE.Color('#93a04e');
  const valleyDry = new THREE.Color('#bf9f62');
  const grassHi = new THREE.Color('#7d8a4a');
  const rockLo = new THREE.Color('#8c786a');
  const rockHi = new THREE.Color('#76778c');
  const snow = new THREE.Color(COLORS.snow);
  const tmp = new THREE.Color();
  const b = new Batch();
  b.add(
    geo,
    (c, n, r) => {
      const rad = Math.hypot(c.x, c.z);
      if (rad < 48) {
        const k = fbm(c.x * 0.035, c.z * 0.035) * 0.5 + 0.5;
        tmp.copy(valleyA).lerp(valleyB, smooth(0.35, 0.75, k));
        if (fbm(c.x * 0.08 + 9, c.z * 0.08) > 0.32) tmp.lerp(valleyDry, 0.6);
        return tmp;
      }
      const h = c.y;
      const snowLine = 115 + fbm(c.x * 0.006, c.z * 0.006) * 45;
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
  physics.box(new THREE.Vector3(0, -0.5, 0), new THREE.Vector3(200, 1, 200));

  // The kora path: packed earth, worn lighter along the middle, edged with stones.
  const pb = new Batch();
  const path = new THREE.RingGeometry(KORA_RADIUS - KORA_WIDTH / 2 - 0.3, KORA_RADIUS + KORA_WIDTH / 2 + 0.3, 150, 3);
  path.rotateX(-Math.PI / 2);
  jitter(path, new THREE.Vector3(0.18, 0, 0.18), 3);
  const dirt = new THREE.Color('#d3b98b');
  const worn = new THREE.Color('#e2cda4');
  pb.add(path, (c) => tmp.copy(dirt).lerp(worn, 1 - Math.min(1, Math.abs(Math.hypot(c.x, c.z) - KORA_RADIUS) / 1.6)), { vary: 0.05, at: new THREE.Vector3(0, 0.05, 0) });
  const pathMesh = pb.build(FLAT.clone(), false);
  (pathMesh.material as THREE.MeshStandardMaterial).polygonOffset = true;
  (pathMesh.material as THREE.MeshStandardMaterial).polygonOffsetFactor = -2;
  scene.add(pathMesh);
}

// ---------------------------------------------------------------- Scatter: grass, rocks, trees

/** Is (x, z) clear of buildings, the path and the wall? */
function clearInside(x: number, z: number) {
  const r = Math.hypot(x, z);
  if (r > WALL_RADIUS - 1.6 || r < 13) return false;
  if (Math.abs(r - KORA_RADIUS) < KORA_WIDTH / 2 + 0.6) return false;
  const { x: hx, z: hz, width, depth } = LAMP_HALL;
  if (Math.abs(x - hx) < width / 2 + 3.5 && Math.abs(z - hz) < depth / 2 + 4) return false;
  const t = Math.atan2(z, x);
  if (t > MANI_FROM - 0.05 && t < MANI_TO + 0.05 && r > 35 && r < 39) return false;
  for (const w of WHEEL_ANGLES) if (Math.abs(t - w) < 0.05 && r > 35) return false;
  if (x > 38 && Math.abs(z) < 6) return false; // the gate
  return true;
}

function instanced(geo: THREE.BufferGeometry, count: number, shadows: boolean, mat: THREE.Material = FLAT) {
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildScatter(scene: THREE.Scene, physics: Physics) {
  const r = rng(2024);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const e = new THREE.Euler();
  const col = new THREE.Color();

  // Grass tufts: three bent blades.
  const tb = new Batch();
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.ConeGeometry(0.045, 0.42, 3);
    blade.translate(0, 0.21, 0);
    blade.rotateZ((i - 1.5) * 0.35);
    blade.rotateY(i * 1.7);
    tb.add(blade, '#ffffff', { vary: 0.1 });
  }
  const tuftGeo = tb.build().geometry;
  const grassColors = ['#a9a24e', '#c4b25a', '#8f9b45', '#c9a960', '#7e8f43'];
  const tuftsIn: THREE.Matrix4[] = [];
  const tuftCols: string[] = [];
  let tries = 0;
  while (tuftsIn.length < 2600 && tries++ < 20000) {
    const x = (r() - 0.5) * 2 * WALL_RADIUS;
    const z = (r() - 0.5) * 2 * WALL_RADIUS;
    const nearPath = Math.abs(Math.hypot(x, z) - KORA_RADIUS) < KORA_WIDTH / 2 + 1.4;
    if (!clearInside(x, z) && !(nearPath && Math.abs(Math.hypot(x, z) - KORA_RADIUS) > KORA_WIDTH / 2 + 0.1 && clearInside(x * 0.9, z * 0.9))) continue;
    if (fbm(x * 0.06, z * 0.06) < -0.15 && !nearPath) continue; // patchy, not uniform
    const sc = 0.7 + r() * 0.9;
    tuftsIn.push(m.compose(p.set(x, 0, z), q.setFromEuler(e.set(0, r() * 6, 0)), s.set(sc, sc * (0.8 + r() * 0.6), sc)).clone());
    tuftCols.push(grassColors[Math.floor(r() * grassColors.length)]);
  }
  // Outside the wall on the lower slopes.
  while (tuftsIn.length < 4200) {
    const t = r() * Math.PI * 2;
    const d = 50 + Math.pow(r(), 1.5) * 110;
    const x = Math.cos(t) * d;
    const z = Math.sin(t) * d;
    const sc = 1 + r() * 1.4;
    tuftsIn.push(m.compose(p.set(x, terrainHeight(x, z) - 0.05, z), q.setFromEuler(e.set(0, r() * 6, 0)), s.set(sc, sc, sc)).clone());
    tuftCols.push(grassColors[Math.floor(r() * grassColors.length)]);
  }
  const tufts = instanced(tuftGeo, tuftsIn.length, false);
  tuftsIn.forEach((mm, i) => {
    tufts.setMatrixAt(i, mm);
    tufts.setColorAt(i, col.set(tuftCols[i]));
  });
  scene.add(tufts);

  // Rocks and boulders.
  const rockGeo = new Batch();
  rockGeo.add(jitter(new THREE.IcosahedronGeometry(1, 0), 0.22, 5), '#ffffff', { vary: 0.12 });
  const rg = rockGeo.build().geometry;
  const rocks: { x: number; z: number; sc: number }[] = [];
  for (let i = 0; i < 90; i++) {
    const x = (r() - 0.5) * 2 * WALL_RADIUS;
    const z = (r() - 0.5) * 2 * WALL_RADIUS;
    if (!clearInside(x, z)) continue;
    rocks.push({ x, z, sc: 0.12 + r() * 0.3 });
  }
  // Small stones along both edges of the kora.
  for (let i = 0; i < 240; i++) {
    const t = (i / 240) * Math.PI * 2 + r() * 0.01;
    const side = i % 2 ? 1 : -1;
    const rad = KORA_RADIUS + side * (KORA_WIDTH / 2 + 0.25 + r() * 0.2);
    const x = Math.cos(t) * rad;
    const z = Math.sin(t) * rad;
    if (side < 0 && !clearInside(x * 0.97, z * 0.97)) continue;
    rocks.push({ x, z, sc: 0.1 + r() * 0.12 });
  }
  for (let i = 0; i < 260; i++) {
    const t = r() * Math.PI * 2;
    const d = 52 + Math.pow(r(), 1.3) * 110;
    const x = Math.cos(t) * d;
    const z = Math.sin(t) * d;
    rocks.push({ x, z, sc: 0.4 + Math.pow(r(), 2) * (d > 90 ? 5 : 2.5) });
  }
  const rockMesh = instanced(rg, rocks.length, true);
  const rockCols = ['#9a8f82', '#8a8178', '#a59a8a', '#7f7a77'];
  rocks.forEach((k, i) => {
    const y = terrainHeight(k.x, k.z) + k.sc * 0.2;
    rockMesh.setMatrixAt(i, m.compose(p.set(k.x, y, k.z), q.setFromEuler(e.set(r() * 3, r() * 3, r() * 3)), s.set(k.sc * (1 + r() * 0.5), k.sc * (0.5 + r() * 0.4), k.sc)));
    rockMesh.setColorAt(i, col.set(rockCols[i % rockCols.length]));
  });
  scene.add(rockMesh);

  // Trees: poplars in groves (a common sight in Tibetan valleys) and dark round junipers.
  const trunkB = new Batch();
  trunkB.add(new THREE.CylinderGeometry(0.1, 0.18, 2.6, 5).translate(0, 1.3, 0), '#6a4a34', { vary: 0.06 });
  const trunkGeo = trunkB.build().geometry;
  const crownB = new Batch();
  const crownG = jitter(new THREE.IcosahedronGeometry(1, 1), 0.12, 9).scale(1, 2.6, 1).translate(0, 4.4, 0);
  crownB.add(crownG, '#ffffff', { vary: 0.12 });
  const crownGeo = crownB.build().geometry;
  const bushB = new Batch();
  bushB.add(jitter(new THREE.IcosahedronGeometry(1, 1), 0.15, 4).scale(1, 0.8, 1).translate(0, 0.6, 0), '#ffffff', { vary: 0.12 });
  const bushGeo = bushB.build().geometry;

  const trees: { x: number; z: number; sc: number; inside: boolean }[] = [];
  const groves = [
    [70, 25], [64, 120], [90, 200], [75, 290], [120, 330], [150, 60], [110, 160],
  ];
  for (const [d, deg] of groves) {
    const cx = Math.cos((deg * Math.PI) / 180) * d;
    const cz = Math.sin((deg * Math.PI) / 180) * d;
    const n = 6 + Math.floor(r() * 8);
    for (let i = 0; i < n; i++) trees.push({ x: cx + (r() - 0.5) * 22, z: cz + (r() - 0.5) * 22, sc: 0.8 + r() * 0.6, inside: false });
  }
  // A few inside the walls, in the open courtyard.
  for (const [x, z] of [[-18, 26], [-24, 16], [22, -22], [-26, -18], [12, -30], [-6, -34]]) trees.push({ x, z, sc: 0.85 + r() * 0.3, inside: true });

  const trunks = instanced(trunkGeo, trees.length, true);
  const crowns = instanced(crownGeo, trees.length, true);
  const crownCols = ['#8ea43f', '#a7ad44', '#c4ad3e', '#7f9a3e', '#b5a03c'];
  trees.forEach((t, i) => {
    const y = terrainHeight(t.x, t.z) - 0.1;
    m.compose(p.set(t.x, y, t.z), q.setFromEuler(e.set(0, r() * 6, 0)), s.set(t.sc, t.sc * (0.9 + r() * 0.3), t.sc));
    trunks.setMatrixAt(i, m);
    crowns.setMatrixAt(i, m);
    crowns.setColorAt(i, col.set(crownCols[Math.floor(r() * crownCols.length)]));
    trunks.setColorAt(i, col.set('#ffffff'));
    if (t.inside) physics.cylinder(new THREE.Vector3(t.x, 1.5, t.z), 0.3 * t.sc, 3);
  });
  scene.add(trunks, crowns);

  const bushes: THREE.Vector3[] = [];
  for (let i = 0; i < 70; i++) {
    const t = r() * Math.PI * 2;
    const d = 50 + r() * 120;
    bushes.push(new THREE.Vector3(Math.cos(t) * d, 0, Math.sin(t) * d));
  }
  const bushMesh = instanced(bushGeo, bushes.length, true);
  bushes.forEach((b, i) => {
    const sc = 0.6 + r() * 1.2;
    bushMesh.setMatrixAt(i, m.compose(p.set(b.x, terrainHeight(b.x, b.z) - 0.1, b.z), q.setFromEuler(e.set(0, r() * 6, 0)), s.set(sc, sc, sc)));
    bushMesh.setColorAt(i, col.set(i % 3 ? '#4f6b3a' : '#5d7a3c'));
  });
  scene.add(bushMesh);
}

// ---------------------------------------------------------------- Architecture

function latheRing(rIn0: number, rOut0: number, rIn1: number, rOut1: number, y0: number, y1: number, segs: number) {
  const pts = [
    new THREE.Vector2(rIn0, y0),
    new THREE.Vector2(rOut0, y0),
    new THREE.Vector2(rOut1, y1),
    new THREE.Vector2(rIn1, y1),
    new THREE.Vector2(rIn0, y0),
  ];
  return new THREE.LatheGeometry(pts, segs);
}

/** Painted beam-ends, a colorful band under Tibetan eaves and door canopies. */
export function beamEnds(b: Batch, length: number, at: THREE.Vector3, rotY = 0, size = 0.14) {
  const n = Math.floor(length / (size * 1.8));
  const cols = [COLORS.blue, COLORS.green, '#c23a2c', '#e0b23a'];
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
  const cols = ['#c23a2c', '#2c5c9e', '#f3ede2', '#3d8a55', '#e0b23a'];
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
  b.add(frame, '#17120f', { rotY, at, vary: 0 });
  const pane = new THREE.BoxGeometry(w, h, 0.07);
  b.add(pane, '#3a2a1c', { rotY, at, vary: 0 });
  const lintel = new THREE.BoxGeometry(w + 0.7, 0.1, 0.18);
  b.add(lintel, COLORS.woodDark, { rotY, at: at.clone().add(new THREE.Vector3(0, h / 2 + 0.2, 0)) });
  shambu(b, w + 0.5, at.clone().add(new THREE.Vector3(0, h / 2 + 0.15, 0).add(new THREE.Vector3(0, 0, 0.06).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY))), rotY);
}

export function buildWall(scene: THREE.Scene, physics: Physics) {
  const b = new Batch();
  const R = WALL_RADIUS;
  const segs = 128;
  b.add(jitter(latheRing(R - 1.05, R + 1.1, R - 1.0, R + 1.05, 0, 0.55, segs), new THREE.Vector3(0.04, 0.03, 0.04), 2), COLORS.stone, { vary: 0.08 });
  b.add(latheRing(R - 0.85, R + 0.9, R - 0.65, R + 0.6, 0.55, 3.25, segs), COLORS.whitewash, { vary: 0.025 });
  b.add(latheRing(R - 0.7, R + 0.66, R - 0.7, R + 0.66, 3.25, 3.8, segs), COLORS.maroon, { vary: 0.05 });
  b.add(latheRing(R - 0.85, R + 0.8, R - 0.8, R + 0.75, 3.8, 3.98, segs), '#5a4a3e', { vary: 0.05 });
  scene.add(b.build());
  physics.ring(WALL_RADIUS, 2, 4.2, 72);

  // East gate (closed in this slice).
  const g = new Batch();
  const gx = WALL_RADIUS;
  const W = 6.4;
  const D = 8.5;
  const H = 6;
  g.add(taperedBox(W + 0.6, 0.7, D + 0.6, 0.05), COLORS.stone, { at: new THREE.Vector3(gx, 0.35, 0), vary: 0.08 });
  g.add(taperedBox(W, H - 0.7, D, 0.3), COLORS.whitewash, { at: new THREE.Vector3(gx, 0.7 + (H - 0.7) / 2, 0), vary: 0.02 });
  g.add(new THREE.BoxGeometry(W - 0.5, 0.75, D - 0.5), COLORS.maroon, { at: new THREE.Vector3(gx, H + 0.37, 0) });
  // Gold mirror discs on the maroon band.
  for (let i = -2; i <= 2; i++) g.add(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 8).rotateZ(Math.PI / 2), COLORS.gold, { at: new THREE.Vector3(gx - (W - 0.5) / 2 - 0.02, H + 0.37, i * 1.4) });
  g.add(new THREE.BoxGeometry(W + 0.2, 0.22, D + 0.2), '#5a4a3e', { at: new THREE.Vector3(gx, H + 0.86, 0) });
  // Door on the inner (west) face.
  const fx = gx - W / 2 + 0.25;
  g.add(new THREE.BoxGeometry(0.2, 3.4, 2.8), COLORS.maroonLight, { at: new THREE.Vector3(fx - 0.05, 1.7 + 0.7, 0), vary: 0.04 });
  g.add(new THREE.BoxGeometry(0.06, 3.4, 0.08), '#2b1a12', { at: new THREE.Vector3(fx - 0.16, 2.4, 0) });
  for (let yy = 0; yy < 4; yy++) for (const zz of [-0.9, -0.3, 0.3, 0.9]) g.add(new THREE.IcosahedronGeometry(0.05, 0), COLORS.gold, { at: new THREE.Vector3(fx - 0.17, 1.2 + yy * 0.8, zz) });
  g.add(new THREE.BoxGeometry(0.4, 3.8, 0.35), COLORS.woodDark, { at: new THREE.Vector3(fx - 0.1, 2.6, -1.6) });
  g.add(new THREE.BoxGeometry(0.4, 3.8, 0.35), COLORS.woodDark, { at: new THREE.Vector3(fx - 0.1, 2.6, 1.6) });
  g.add(new THREE.BoxGeometry(0.5, 0.25, 3.9), COLORS.woodDark, { at: new THREE.Vector3(fx - 0.15, 4.5, 0) });
  beamEnds(g, 3.6, new THREE.Vector3(fx - 0.3, 4.75, 0), Math.PI / 2);
  g.add(new THREE.BoxGeometry(1.0, 0.18, 4.4), COLORS.woodDark, { at: new THREE.Vector3(fx - 0.4, 4.95, 0) });
  window_(g, new THREE.Vector3(fx - 0.05, 4.2, -3.1), -Math.PI / 2, 0.5, 0.7);
  window_(g, new THREE.Vector3(fx - 0.05, 4.2, 3.1), -Math.PI / 2, 0.5, 0.7);
  scene.add(g.build());
  physics.box(new THREE.Vector3(gx, 3, 0), new THREE.Vector3(W, 6, D));
}

/** The central temple (Mount Meru), seen across the courtyard. Built out in milestone 3. */
export function buildCentralTemple(scene: THREE.Scene, physics: Physics) {
  const b = new Batch();
  const gold = new Batch();
  const tiers = [
    { w: 18, h: 7.5, y: 0.6 },
    { w: 12.5, h: 5, y: 8.9 },
    { w: 8, h: 4, y: 14.7 },
  ];
  b.add(taperedBox(20, 0.6, 20, 0.1), COLORS.stone, { at: new THREE.Vector3(0, 0.3, 0), vary: 0.08 });
  for (const [i, t] of tiers.entries()) {
    b.add(taperedBox(t.w, t.h, t.w, 0.35), COLORS.whitewash, { at: new THREE.Vector3(0, t.y + t.h / 2, 0), vary: 0.02 });
    b.add(new THREE.BoxGeometry(t.w - 0.55, 0.8, t.w - 0.55), COLORS.maroon, { at: new THREE.Vector3(0, t.y + t.h + 0.4, 0), vary: 0.05 });
    b.add(new THREE.BoxGeometry(t.w + 0.3, 0.25, t.w + 0.3), '#5a4a3e', { at: new THREE.Vector3(0, t.y + t.h + 0.92, 0) });
    // Rows of windows on each face.
    const n = i === 0 ? 5 : i === 1 ? 3 : 2;
    for (let side = 0; side < 4; side++) {
      const rot = (side * Math.PI) / 2;
      for (let k = 0; k < n; k++) {
        const off = (k - (n - 1) / 2) * (t.w / (n + 0.5));
        const v = new THREE.Vector3(off, t.y + t.h * 0.55, t.w / 2 - 0.35 * 0.55 + 0.03).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot);
        window_(b, v, rot, 0.8, 1.05);
      }
    }
  }
  // Gold roof with flared eaves on the top tier.
  const roofPts = [
    [7.4, 0], [6.6, 0.25], [5.2, 0.8], [3.4, 1.9], [1.4, 3.3], [0.1, 3.9],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  gold.add(new THREE.LatheGeometry(roofPts, 4, Math.PI / 4), COLORS.gold, { at: new THREE.Vector3(0, 19.8, 0), vary: 0.06 });
  gold.add(new THREE.CylinderGeometry(0.2, 0.45, 1.2, 6), COLORS.gold, { at: new THREE.Vector3(0, 24.2, 0) });
  gold.add(new THREE.IcosahedronGeometry(0.5, 0), COLORS.gold, { at: new THREE.Vector3(0, 25.1, 0) });
  gold.add(new THREE.ConeGeometry(0.28, 1.1, 6), COLORS.gold, { at: new THREE.Vector3(0, 26, 0) });
  scene.add(b.build(), gold.build(FLAT_GOLD));
  physics.box(new THREE.Vector3(0, 4, 0), new THREE.Vector3(20, 8, 20));
}
