import * as THREE from 'three';
import { PALETTE, friezeTexture } from '../textures';
import { KORA_RADIUS, KORA_WIDTH, WALL_RADIUS } from '../layout';
import type { Physics } from '../physics';

export const SUN_DIR = new THREE.Vector3(-0.55, 0.32, 0.62).normalize(); // low, from the south-west
const HORIZON = new THREE.Color('#f2d3a6');
const ZENITH = new THREE.Color('#8fb6d8');

function rand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildSky(scene: THREE.Scene) {
  const geo = new THREE.SphereGeometry(900, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uHorizon: { value: HORIZON },
      uZenith: { value: ZENITH },
      uSun: { value: SUN_DIR },
    },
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
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.55));
        float s = max(dot(normalize(vDir), uSun), 0.0);
        col += vec3(1.0, 0.82, 0.55) * (pow(s, 6.0) * 0.35 + pow(s, 400.0) * 1.5);
        if (vDir.y < 0.0) col = uHorizon;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(geo, mat);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  scene.add(sky);
  scene.fog = new THREE.Fog(new THREE.Color('#ecdcc4'), 90, 700);
  scene.background = HORIZON.clone();
}

export function buildLights(scene: THREE.Scene) {
  const hemi = new THREE.HemisphereLight('#d6e4f0', '#a08a66', 1.45);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffd49a', 2.9);
  sun.position.copy(SUN_DIR).multiplyScalar(80);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const s = 34;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 200 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  return sun;
}

export function buildGround(scene: THREE.Scene, physics: Physics) {
  const r = rand(7);
  const grid = new THREE.PlaneGeometry(1200, 1200, 120, 120);
  grid.rotateX(-Math.PI / 2);
  const pos = grid.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const a = new THREE.Color('#cdb27a');
  const b = new THREE.Color('#a9a160');
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const d = Math.hypot(x, z);
    // Gentle rise beyond the wall toward the mountains
    const rise = d > WALL_RADIUS + 20 ? Math.min(22, Math.pow((d - WALL_RADIUS - 20) / 220, 2) * 26) : 0;
    pos.setY(i, rise + (d > WALL_RADIUS + 4 ? (r() - 0.5) * 0.6 : 0));
    c.copy(a).lerp(b, r() * 0.7 + Math.sin(x * 0.05) * Math.cos(z * 0.04) * 0.3);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  grid.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  grid.computeVertexNormals();
  const ground = new THREE.Mesh(grid, new THREE.MeshLambertMaterial({ vertexColors: true }));
  ground.receiveShadow = true;
  scene.add(ground);

  physics.box(new THREE.Vector3(0, -0.5, 0), new THREE.Vector3(200, 1, 200));

  // Kora path: a packed-earth ring worn by feet.
  const path = new THREE.RingGeometry(KORA_RADIUS - KORA_WIDTH / 2, KORA_RADIUS + KORA_WIDTH / 2, 160, 3);
  path.rotateX(-Math.PI / 2);
  const pp = path.attributes.position as THREE.BufferAttribute;
  const pc = new Float32Array(pp.count * 3);
  const dirt = new THREE.Color('#d8c29a');
  for (let i = 0; i < pp.count; i++) {
    c.copy(dirt).offsetHSL(0, 0, (r() - 0.5) * 0.06);
    pc.set([c.r, c.g, c.b], i * 3);
  }
  path.setAttribute('color', new THREE.BufferAttribute(pc, 3));
  const pathMesh = new THREE.Mesh(
    path,
    new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  pathMesh.position.y = 0.02;
  pathMesh.receiveShadow = true;
  scene.add(pathMesh);
}

export function buildMountains(scene: THREE.Scene) {
  const r = rand(42);
  const geos: THREE.BufferGeometry[] = [];
  const rock = new THREE.Color('#857f97');
  const rockFar = new THREE.Color('#aab2cc');
  const snow = new THREE.Color('#f7f6f2');
  for (let i = 0; i < 34; i++) {
    const t = (i / 34) * Math.PI * 2 + r() * 0.15;
    const dist = 320 + r() * 180;
    const h = 55 + r() * 95;
    const rad = 75 + r() * 60;
    const g = new THREE.ConeGeometry(rad, h, 7 + Math.floor(r() * 4), 4);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let j = 0; j < p.count; j++) {
      const y = p.getY(j);
      if (y < h / 2 - 0.01 && y > -h / 2 + 0.01) {
        p.setX(j, p.getX(j) * (0.8 + r() * 0.4));
        p.setZ(j, p.getZ(j) * (0.8 + r() * 0.4));
        p.setY(j, y + (r() - 0.5) * h * 0.08);
      }
    }
    g.translate(Math.cos(t) * dist, h / 2 + 10, Math.sin(t) * dist);
    const g2 = g.toNonIndexed();
    g.dispose();
    const p2 = g2.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(p2.count * 3);
    const c = new THREE.Color();
    for (let tri = 0; tri < p2.count; tri += 3) {
      const yAvg = (p2.getY(tri) + p2.getY(tri + 1) + p2.getY(tri + 2)) / 3 - 10;
      const snowy = yAvg > h * (0.42 + r() * 0.12);
      c.copy(rock).lerp(rockFar, Math.min(1, (dist - 320) / 180)).offsetHSL(0, 0, (r() - 0.5) * 0.05);
      if (snowy) c.copy(snow);
      for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (tri + k) * 3);
    }
    g2.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g2.computeVertexNormals();
    geos.push(g2);
  }
  const merged = mergeGeometries(geos);
  const mesh = new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  scene.add(mesh);
}

/** Minimal merge for non-indexed geometries with position + color. */
function mergeGeometries(geos: THREE.BufferGeometry[]) {
  let n = 0;
  for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array as Float32Array, o * 3);
    col.set(g.attributes.color.array as Float32Array, o * 3);
    o += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeVertexNormals();
  return out;
}

export const whitewash = () => new THREE.MeshStandardMaterial({ color: PALETTE.whitewash, roughness: 0.95 });
export const maroon = () => new THREE.MeshStandardMaterial({ color: PALETTE.maroon, roughness: 0.9 });
export const gold = () =>
  new THREE.MeshStandardMaterial({ color: PALETTE.gold, roughness: 0.35, metalness: 0.75 });

function latheRing(rIn: number, rOut: number, y0: number, y1: number, segs = 160) {
  const pts = [
    new THREE.Vector2(rIn, y0),
    new THREE.Vector2(rOut, y0),
    new THREE.Vector2(rOut, y1),
    new THREE.Vector2(rIn, y1),
    new THREE.Vector2(rIn, y0),
  ];
  return new THREE.LatheGeometry(pts, segs);
}

export function buildWall(scene: THREE.Scene, physics: Physics) {
  const thick = 1.4;
  const h = 3.2;
  const body = new THREE.Mesh(latheRing(WALL_RADIUS - thick / 2, WALL_RADIUS + thick / 2, 0, h), whitewash());
  body.castShadow = body.receiveShadow = true;
  const band = new THREE.Mesh(
    latheRing(WALL_RADIUS - thick / 2 - 0.05, WALL_RADIUS + thick / 2 + 0.05, h, h + 0.55),
    maroon(),
  );
  const cap = new THREE.Mesh(
    latheRing(WALL_RADIUS - thick / 2 - 0.15, WALL_RADIUS + thick / 2 + 0.15, h + 0.55, h + 0.7),
    new THREE.MeshStandardMaterial({ color: '#6f5a48', roughness: 1 }),
  );
  scene.add(body, band, cap);
  physics.ring(WALL_RADIUS, thick, 4, 72);

  // East gate (closed for this slice). Gatehouse straddles the wall.
  const gate = new THREE.Group();
  const gw = 7;
  const house = new THREE.Mesh(new THREE.BoxGeometry(5, 5, gw), whitewash());
  house.position.y = 2.5;
  const fr = friezeTexture();
  fr.repeat.set(4, 1);
  const frieze = new THREE.Mesh(
    new THREE.BoxGeometry(5.1, 0.7, gw + 0.1),
    new THREE.MeshStandardMaterial({ map: fr, roughness: 0.9 }),
  );
  frieze.position.y = 5.05;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.3, gw + 0.8), gold());
  roof.position.y = 5.55;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3, 2.6), maroon());
  door.position.set(-2.55, 1.5, 0);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.35, 3.4), new THREE.MeshStandardMaterial({ color: '#3a2418' }));
  lintel.position.set(-2.6, 3.15, 0);
  gate.add(house, frieze, roof, door, lintel);
  gate.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
  });
  gate.position.set(WALL_RADIUS, 0, 0);
  scene.add(gate);
  physics.box(new THREE.Vector3(WALL_RADIUS, 2.5, 0), new THREE.Vector3(5, 5, gw));
}

/** Distant silhouette of the central temple (Mount Meru). Built out in milestone 3. */
export function buildCentralTemple(scene: THREE.Scene, physics: Physics) {
  const g = new THREE.Group();
  const tiers = [
    { w: 18, h: 7, y: 0 },
    { w: 12, h: 5, y: 7.6 },
    { w: 7, h: 4, y: 13.2 },
  ];
  for (const t of tiers) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.w), whitewash());
    m.position.y = t.y + t.h / 2;
    const band = new THREE.Mesh(new THREE.BoxGeometry(t.w + 0.1, 0.6, t.w + 0.1), maroon());
    band.position.y = t.y + t.h - 0.3;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(t.w + 1.6, 0.35, t.w + 1.6), gold());
    roof.position.y = t.y + t.h + 0.17;
    g.add(m, band, roof);
  }
  const top = new THREE.Mesh(new THREE.ConeGeometry(4.6, 3.6, 4), gold());
  top.rotation.y = Math.PI / 4;
  top.position.y = 17.2 + 1.8 + 0.35;
  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.4, 2.2, 8), gold());
  finial.position.y = 22.2;
  g.add(top, finial);
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
  });
  scene.add(g);
  physics.box(new THREE.Vector3(0, 4, 0), new THREE.Vector3(19.6, 8, 19.6));
}
