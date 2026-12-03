import * as THREE from 'three';
import { PALETTE } from '../textures';
import { LAMP_HALL, WALL_RADIUS, deg, onKora } from '../layout';
import type { Physics } from '../physics';

// Traditional order: blue, white, red, green, yellow (sky, wind, fire, water, earth).
const ORDER = [PALETTE.flagBlue, PALETTE.flagWhite, PALETTE.flagRed, PALETTE.flagGreen, PALETTE.flagYellow];

export interface FlagSystem {
  update(time: number): void;
  /** Wind strength 0..1 (from the wind sound's gusts). */
  setWind(w: number): void;
  setStill(still: boolean): void;
  centers: THREE.Vector3[];
}

/**
 * Strings of prayer flags, drawn as one instanced mesh with a wind shader.
 * TODO(art): print the wind horse and mantras on the flags from a public-domain woodblock.
 */
export function buildFlags(scene: THREE.Scene, physics: Physics): FlagSystem {
  const poleMat = new THREE.MeshStandardMaterial({ color: '#6b4a2e', roughness: 0.9, flatShading: true });
  const poleH = 5.2;
  const poles: THREE.Vector3[] = [];
  const angles = [-24, -10, 10, 24, 38, 52, 66, 80, 100, 114];
  for (const a of angles) {
    const p = onKora(deg(a), WALL_RADIUS - 2.3);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, poleH, 5), poleMat);
    pole.position.set(p.x, poleH / 2, p.z);
    pole.castShadow = true;
    scene.add(pole);
    physics.cylinder(new THREE.Vector3(p.x, poleH / 2, p.z), 0.15, poleH);
    poles.push(new THREE.Vector3(p.x, poleH - 0.1, p.z));
  }

  const { x: cx, z: cz, width: W, depth: D, height: H } = LAMP_HALL;
  const lines: [THREE.Vector3, THREE.Vector3][] = [];
  // String flags between neighbouring poles, except across a gate (at a multiple of 90 degrees).
  for (let i = 0; i < poles.length - 1; i++) {
    if (Math.floor(angles[i] / 90) !== Math.floor(angles[i + 1] / 90)) continue;
    lines.push([poles[i], poles[i + 1]]);
  }
  const roofL = new THREE.Vector3(cx - W / 2, H + 1.2, cz + D / 2);
  const roofR = new THREE.Vector3(cx + W / 2, H + 1.2, cz + D / 2);
  lines.push([roofR, poles[angles.indexOf(80)]], [roofL, poles[angles.indexOf(100)]], [roofL, roofR]);

  const flagW = 0.34;
  const flagH = 0.42;
  const spacing = 0.42;
  const placements: { pos: THREE.Vector3; dir: THREE.Vector3; color: string }[] = [];
  const cord = new THREE.LineBasicMaterial({ color: '#4a3a2a' });
  const centers: THREE.Vector3[] = [];
  for (const [a, b] of lines) {
    const len = a.distanceTo(b);
    const sag = Math.min(1.4, len * 0.08);
    const n = Math.floor(len / spacing);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const k = i / 24;
      pts.push(a.clone().lerp(b, k).setY(THREE.MathUtils.lerp(a.y, b.y, k) - Math.sin(Math.PI * k) * sag));
    }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cord));
    const dir = b.clone().sub(a).setY(0).normalize();
    for (let i = 1; i < n; i++) {
      const k = i / n;
      const pos = a.clone().lerp(b, k);
      pos.y = THREE.MathUtils.lerp(a.y, b.y, k) - Math.sin(Math.PI * k) * sag;
      placements.push({ pos, dir, color: ORDER[(i - 1) % ORDER.length] });
    }
    centers.push(a.clone().lerp(b, 0.5).setY(a.y - sag));
  }

  const geo = new THREE.PlaneGeometry(flagW, flagH, 3, 3);
  geo.translate(0, -flagH / 2, 0); // hang from the top edge
  const uniforms = { uTime: { value: 0 }, uWind: { value: 1 } };
  let calm = false;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide, flatShading: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWind = uniforms.uWind;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uWind;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float hang = clamp(-position.y / ${flagH.toFixed(2)}, 0.0, 1.0);
        float phase = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5;
        float w = sin(uTime * 3.1 + phase + position.x * 6.0) * 0.6 + sin(uTime * 5.3 + phase * 1.7) * 0.4;
        transformed.z += w * hang * 0.16 * uWind;
        transformed.y += abs(w) * hang * 0.03 * uWind;`,
      );
  };
  const mesh = new THREE.InstancedMesh(geo, mat, placements.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const color = new THREE.Color();
  placements.forEach((p, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-p.dir.z, p.dir.x));
    m.compose(p.pos, q, one);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, color.set(p.color));
  });
  mesh.frustumCulled = false;
  scene.add(mesh);

  return {
    update(time: number) {
      uniforms.uTime.value = time;
    },
    setStill(still: boolean) {
      calm = still;
    },
    setWind(w: number) {
      uniforms.uWind.value = calm ? 0.15 : 0.55 + w * 0.8;
    },
    centers,
  };
}
