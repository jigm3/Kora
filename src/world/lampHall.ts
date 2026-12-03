import * as THREE from 'three';
import { LAMP_HALL } from '../layout';
import type { Physics } from '../physics';
import { radialSprite } from '../textures';
import { Batch, COLORS, FLAT_GOLD, paint, rng } from '../lowpoly';
import { beamEnds, shambu, window_ } from './environment';

const goldMat = FLAT_GOLD;

export class ButterLamp {
  group = new THREE.Group();
  lit = false;
  private flame: THREE.Mesh;
  private glow: THREE.Sprite;
  light: THREE.PointLight;
  private litAt = 0;
  private seed = Math.random() * 100;

  constructor(glowTex: THREE.Texture, public index: number) {
    const bowlPts = [
      [0.0, 0.0], [0.13, 0.0], [0.14, 0.03], [0.05, 0.06], [0.045, 0.2], [0.1, 0.24], [0.18, 0.3], [0.2, 0.39], [0.0, 0.39],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const bowl = new THREE.Mesh(paint(new THREE.LatheGeometry(bowlPts, 8), COLORS.gold, 0.05), goldMat);
    bowl.castShadow = true;
    const butter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.17, 0.012, 8),
      new THREE.MeshStandardMaterial({ color: '#f3e3a8', roughness: 0.6, flatShading: true }),
    );
    butter.position.y = 0.39;
    const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.05, 4), new THREE.MeshBasicMaterial({ color: '#2a2018' }));
    wick.position.y = 0.415;
    const flameGeo = new THREE.OctahedronGeometry(0.035, 0);
    flameGeo.scale(1, 2.4, 1).translate(0, 0.075, 0);
    this.flame = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.6, 0.6), toneMapped: false }));
    this.flame.position.y = 0.41;
    this.flame.visible = false;
    this.glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTex, color: '#ffb347', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }),
    );
    this.glow.scale.setScalar(0.7);
    this.glow.position.y = 0.5;
    // Lights exist from the start at zero intensity, so lighting a lamp never recompiles shaders.
    this.light = new THREE.PointLight('#ffb766', 0, 6.5, 1.6);
    this.light.position.y = 0.6;
    this.group.add(bowl, butter, wick, this.flame, this.glow, this.light);
  }

  ignite(now: number) {
    if (this.lit) return false;
    this.lit = true;
    this.litAt = now;
    this.flame.visible = true;
    return true;
  }

  update(now: number, reducedMotion: boolean) {
    if (!this.lit) return;
    const grow = Math.min(1, (now - this.litAt) / 0.8);
    const s = this.seed + now;
    const flicker = reducedMotion ? 1 : 0.86 + Math.sin(s * 13.1) * 0.05 + Math.sin(s * 7.3 + 1.7) * 0.06 + Math.sin(s * 23.9) * 0.03;
    this.flame.scale.set(grow, grow * flicker, grow);
    this.flame.rotation.y = s * 0.7;
    (this.glow.material as THREE.SpriteMaterial).opacity = 0.7 * grow * flicker;
    this.light.intensity = 1.6 * grow * flicker;
  }
}

export interface LampHall {
  lamps: ButterLamp[];
  screen: THREE.Vector3;
  incense: { update(dt: number): void };
  doorway: THREE.Vector3;
}

export function buildLampHall(scene: THREE.Scene, physics: Physics, count = 6): LampHall {
  const { x: cx, z: cz, width: W, depth: D, height: H } = LAMP_HALL;
  const T = 0.7; // wall thickness at the base
  const TAPER = 0.18;
  const doorW = 2.4;
  const doorH = 3.0;
  const hall = new THREE.Group();
  hall.position.set(cx, 0, cz);
  scene.add(hall);
  const b = new Batch();
  const gb = new Batch();
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  /** Box in hall coordinates whose outer faces lean inward toward the top. */
  const wall = (x: number, y: number, z: number, w: number, h: number, d: number, collide = true) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const k = p.getY(i) / H;
      if (Math.abs(p.getX(i)) > W / 2 - 0.01) p.setX(i, p.getX(i) - Math.sign(p.getX(i)) * TAPER * k);
      if (Math.abs(p.getZ(i)) > D / 2 - 0.01) p.setZ(i, p.getZ(i) - Math.sign(p.getZ(i)) * TAPER * k);
    }
    b.add(g, COLORS.whitewash, { vary: 0.02 });
    if (collide) physics.box(V(cx + x, y, cz + z), V(w, h, d));
  };
  wall(0, H / 2, -D / 2 + T / 2, W, H, T); // north (back)
  wall(-W / 2 + T / 2, H / 2, 0, T, H, D); // west
  wall(W / 2 - T / 2, H / 2, 0, T, H, D); // east
  const side = (W - doorW) / 2;
  wall(-W / 2 + side / 2, H / 2, D / 2 - T / 2, side, H, T);
  wall(W / 2 - side / 2, H / 2, D / 2 - T / 2, side, H, T);
  wall(0, (H + doorH) / 2, D / 2 - T / 2, doorW, H - doorH, T, false);

  // Stone plinth and entrance step.
  b.add(new THREE.BoxGeometry(W + 0.5, 0.3, D + 0.5), COLORS.stone, { at: V(0, 0.15, 0), vary: 0.07 });
  b.add(new THREE.BoxGeometry(doorW + 1.2, 0.16, 1.0), COLORS.stoneDark, { at: V(0, 0.08, D / 2 + 0.6), vary: 0.05 });

  // Maroon band (penbey) with gold discs, dark parapet cap.
  const topW = W - 2 * TAPER;
  const topD = D - 2 * TAPER;
  b.add(new THREE.BoxGeometry(topW + 0.04, 0.85, topD + 0.04), COLORS.maroon, { at: V(0, H + 0.42, 0), vary: 0.05 });
  for (let i = -2; i <= 2; i++) gb.add(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 8).rotateX(Math.PI / 2), COLORS.gold, { at: V(i * 1.8, H + 0.42, topD / 2 + 0.03) });
  b.add(new THREE.BoxGeometry(topW + 0.5, 0.24, topD + 0.5), '#5a4a3e', { at: V(0, H + 0.97, 0), vary: 0.04 });
  // Gold victory banners (gyaltsen) on the front roof corners.
  for (const gx of [-topW / 2 + 0.2, topW / 2 - 0.2]) {
    gb.add(new THREE.CylinderGeometry(0.2, 0.3, 0.9, 6), COLORS.gold, { at: V(gx, H + 1.55, topD / 2 - 0.2) });
    gb.add(new THREE.CylinderGeometry(0.32, 0.3, 0.12, 6), COLORS.gold, { at: V(gx, H + 2.05, topD / 2 - 0.2) });
    gb.add(new THREE.IcosahedronGeometry(0.13, 0), COLORS.gold, { at: V(gx, H + 2.25, topD / 2 - 0.2) });
  }

  // Door: dark trapezoid surround, painted canopy, striped valance.
  const front = D / 2 + 0.02;
  b.add(new THREE.BoxGeometry(0.28, doorH + 0.1, 0.3), COLORS.woodDark, { at: V(-doorW / 2 - 0.12, doorH / 2 + 0.1, front) });
  b.add(new THREE.BoxGeometry(0.28, doorH + 0.1, 0.3), COLORS.woodDark, { at: V(doorW / 2 + 0.12, doorH / 2 + 0.1, front) });
  b.add(new THREE.BoxGeometry(doorW + 1.0, 0.24, 0.4), COLORS.woodDark, { at: V(0, doorH + 0.22, front + 0.05) });
  beamEnds(b, doorW + 0.9, V(0, doorH + 0.45, front + 0.2));
  b.add(new THREE.BoxGeometry(doorW + 1.6, 0.14, 0.9), COLORS.woodDark, { at: V(0, doorH + 0.62, front + 0.25) });
  b.add(new THREE.BoxGeometry(doorW + 1.8, 0.1, 1.0), COLORS.maroon, { at: V(0, doorH + 0.74, front + 0.25) });
  shambu(b, doorW + 0.4, V(0, doorH + 0.06, front + 0.2));
  // Door leaves swung open inside, with gold studs.
  for (const s of [-1, 1]) {
    const lx = s * (doorW / 2 - 0.05);
    b.add(new THREE.BoxGeometry(0.1, doorH - 0.1, doorW / 2), COLORS.maroonLight, { at: V(lx, doorH / 2 + 0.25, D / 2 - T - doorW / 4 - 0.05), vary: 0.04 });
    for (let k = 0; k < 3; k++) gb.add(new THREE.IcosahedronGeometry(0.04, 0), COLORS.gold, { at: V(lx - s * 0.06, 1.0 + k * 0.8, D / 2 - T - doorW / 4) });
  }
  for (const wx of [-3.3, 3.3]) window_(b, V(wx, 2.45, D / 2 - TAPER * (2.45 / H) + 0.03), 0, 0.6, 0.8);
  for (const wz of [-1.5, 1.5]) window_(b, V(W / 2 - TAPER * (2.6 / H) + 0.03, 2.6, wz), Math.PI / 2, 0.5, 0.7);

  // Interior: warm painted walls, dark wooden floor and ceiling, red pillars.
  const IN = { w: W - 2 * T, d: D - 2 * T };
  b.add(new THREE.BoxGeometry(IN.w, 0.06, IN.d), '#5a3420', { at: V(0, 0.28, 0), vary: 0.06 });
  b.add(new THREE.BoxGeometry(IN.w, 0.12, IN.d), '#3d2416', { at: V(0, H - 0.06, 0), vary: 0.05 });
  for (let i = -2; i <= 2; i++) b.add(new THREE.BoxGeometry(0.22, 0.22, IN.d), '#6b2a1c', { at: V(i * 1.6, H - 0.22, 0) });
  const lining = '#9c7148';
  b.add(new THREE.BoxGeometry(IN.w, H - 0.3, 0.04), lining, { at: V(0, H / 2 + 0.1, -IN.d / 2 + 0.02), vary: 0.04 });
  b.add(new THREE.BoxGeometry(0.04, H - 0.3, IN.d), lining, { at: V(-IN.w / 2 + 0.02, H / 2 + 0.1, 0), vary: 0.04 });
  b.add(new THREE.BoxGeometry(0.04, H - 0.3, IN.d), lining, { at: V(IN.w / 2 - 0.02, H / 2 + 0.1, 0), vary: 0.04 });
  for (const sx of [-1, 1]) b.add(new THREE.BoxGeometry((IN.w - doorW) / 2, H - 0.3, 0.04), lining, { at: V(sx * (doorW / 2 + (IN.w - doorW) / 4), H / 2 + 0.1, IN.d / 2 - 0.02), vary: 0.04 });
  // A painted green-and-blue dado band around the inner walls.
  b.add(new THREE.BoxGeometry(IN.w - 0.02, 0.35, 0.05), COLORS.green, { at: V(0, 1.2, -IN.d / 2 + 0.03) });
  b.add(new THREE.BoxGeometry(IN.w - 0.02, 0.12, 0.06), COLORS.blue, { at: V(0, 1.42, -IN.d / 2 + 0.03) });
  physics.box(V(cx, 0.15, cz), V(W, 0.3, D)); // step up into the hall

  for (const px of [-2, 2]) {
    b.add(new THREE.CylinderGeometry(0.2, 0.22, H - 0.3, 8), '#9b2b20', { at: V(px, 0.3 + (H - 0.3) / 2, 0.5), vary: 0.05 });
    b.add(new THREE.BoxGeometry(1.2, 0.22, 0.38), COLORS.woodDark, { at: V(px, H - 0.45, 0.5) });
    b.add(new THREE.BoxGeometry(0.8, 0.18, 0.34), COLORS.blue, { at: V(px, H - 0.62, 0.5) });
    physics.cylinder(V(cx + px, H / 2, cz + 0.5), 0.24, H);
  }

  // Stepped altar against the back wall, draped in yellow.
  const altarZ = -IN.d / 2 + 0.55;
  b.add(new THREE.BoxGeometry(6.0, 0.95, 1.0), '#6b2a1c', { at: V(0, 0.3 + 0.47, altarZ), vary: 0.05 });
  b.add(new THREE.BoxGeometry(5.2, 0.6, 0.6), '#5a2216', { at: V(0, 1.25 + 0.3, altarZ - 0.2), vary: 0.05 });
  gb.add(new THREE.BoxGeometry(6.1, 0.06, 1.06), COLORS.gold, { at: V(0, 1.27, altarZ) });
  const cloth = new THREE.BoxGeometry(5.8, 0.6, 0.03);
  b.add(cloth, '#e0ad2a', { at: V(0, 0.95, altarZ + 0.52), vary: 0.05 });
  for (let i = 0; i < 9; i++) b.add(new THREE.ConeGeometry(0.17, 0.22, 3).rotateX(Math.PI), COLORS.red, { at: V(-2.6 + i * 0.65, 0.57, altarZ + 0.54) });
  physics.box(V(cx, 0.8, cz + altarZ), V(6.0, 1.6, 1.0));

  // The screen on the east wall, where Anatomy Type can be played.
  b.add(new THREE.BoxGeometry(0.1, 1.1, 1.75), '#2b1d15', { at: V(IN.w / 2 - 0.08, 1.8, 0.5) });
  const display = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.9), new THREE.MeshBasicMaterial({ map: screenTexture(), toneMapped: false }));
  display.rotation.y = -Math.PI / 2;
  display.position.set(IN.w / 2 - 0.14, 1.8, 0.5);
  hall.add(display);

  // Juniper incense burner (sangkhang) beside the door, with rising smoke.
  const bx = W / 2 + 1.7;
  const bz = D / 2 + 1.7;
  b.add(new THREE.CylinderGeometry(0.55, 0.65, 0.9, 8), COLORS.whitewash, { at: V(bx, 0.45, bz), vary: 0.03 });
  b.add(new THREE.CylinderGeometry(0.4, 0.55, 0.5, 8), COLORS.whitewash, { at: V(bx, 1.15, bz), vary: 0.03 });
  b.add(new THREE.CylinderGeometry(0.46, 0.36, 0.3, 8, 1, true), COLORS.maroon, { at: V(bx, 1.5, bz) });
  b.add(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 8), '#2a1d16', { at: V(bx, 1.5, bz) });
  physics.cylinder(V(cx + bx, 0.75, cz + bz), 0.65, 1.5);
  const incense = smoke(hall, V(bx, 1.6, bz));

  hall.add(b.build(), gb.build(goldMat));

  const glowTex = radialSprite('rgba(255,220,150,1)', 'rgba(255,160,60,0)');
  const lamps: ButterLamp[] = [];
  // One lamp per project, evenly along the altar.
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * Math.min(1.5, 5.2 / count);
    const lamp = new ButterLamp(glowTex, i);
    lamp.group.position.set(x, 1.3, altarZ + 0.22);
    hall.add(lamp.group);
    lamps.push(lamp);
  }

  return {
    lamps,
    screen: V(cx + IN.w / 2 - 0.8, 1.2, cz + 0.5),
    incense,
    doorway: V(cx, 0, cz + D / 2 + 1.2),
  };
}

function screenTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 300;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 300);
  g.addColorStop(0, '#16324a');
  g.addColorStop(1, '#0b1a28');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 300);
  ctx.fillStyle = '#f4efe6';
  ctx.font = '600 46px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Anatomy Type', 256, 130);
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillStyle = '#d6a032';
  ctx.fillText('Press E / tap to play', 256, 190);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function smoke(parent: THREE.Object3D, origin: THREE.Vector3) {
  // Low-poly smoke: small faceted puffs that rise, drift and fade.
  const r = rng(3);
  const geo = new THREE.IcosahedronGeometry(0.5, 0);
  const puffs: { m: THREE.Mesh; age: number; life: number; drift: number }[] = [];
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: '#efeae2', flatShading: true, transparent: true, depthWrite: false }));
    parent.add(m);
    puffs.push({ m, age: (i / 12) * 6, life: 6, drift: r() * Math.PI * 2 });
  }
  return {
    update(dt: number) {
      for (const p of puffs) {
        p.age += dt;
        if (p.age > p.life) {
          p.age = 0;
          p.drift = Math.random() * Math.PI * 2;
        }
        const k = p.age / p.life;
        p.m.position.set(origin.x + Math.sin(p.drift + k * 3) * 0.25 + k * 1.4, origin.y + k * 5, origin.z + Math.cos(p.drift + k * 2) * 0.2 - k * 0.7);
        p.m.scale.setScalar(0.25 + k * 1.3);
        p.m.rotation.set(k * 2 + p.drift, k * 3, 0);
        (p.m.material as THREE.MeshLambertMaterial).opacity = Math.sin(Math.PI * k) * 0.55;
      }
    },
  };
}
