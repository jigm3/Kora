import * as THREE from 'three';
import type { Panel } from '../content';
import type { PlaceCtx, Target } from '../interactions';
import { Batch, COLORS, FLAT_GOLD, jitter, rng } from '../lowpoly';
import type { Physics } from '../physics';
import { radialSprite } from '../textures';
import { ButterLamp } from '../world/lampHall';

export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** What a room needs from the app. */
export interface RoomCtx extends PlaceCtx {
  openPanel(p: Panel, opts?: { playEmbed?: boolean }): void;
}

/** An interior: its own scene, lit and fogged on its own, with colliders far from the monastery. */
export interface Room {
  scene: THREE.Scene;
  /** Where the visitor appears (world) and which way they face. */
  spawn: THREE.Vector3;
  facing: number;
  /** The way out (world), shown as a "Leave" target. */
  exit: THREE.Vector3;
  /** Where the chant comes from indoors, if anywhere. */
  chant?: THREE.Vector3;
  targets: Target[];
  /** Things to do on entering (first time and every time). */
  onEnter?(first: boolean): void;
  update(dt: number, now: number, player: THREE.Vector3, reduced: boolean): void;
  /** Shortcuts for automated checks. */
  debug?: Record<string, () => void>;
}

/**
 * Building helpers for a room whose local origin sits at `origin` in the world. Everything is
 * added to `group` in local coordinates; colliders are created at origin + local.
 */
export class RoomKit {
  scene = new THREE.Scene();
  group = new THREE.Group();
  lamps: ButterLamp[] = [];
  targets: Target[] = [];
  private glow = radialSprite('rgba(255,220,150,1)', 'rgba(255,160,60,0)');

  constructor(public origin: THREE.Vector3, private physics: Physics, public ctx: RoomCtx, background: THREE.ColorRepresentation, fog: THREE.ColorRepresentation, density: number) {
    this.scene.background = new THREE.Color(background);
    this.scene.fog = new THREE.FogExp2(fog, density);
    this.group.position.copy(origin);
    this.scene.add(this.group);
  }

  w(local: THREE.Vector3) {
    return local.clone().add(this.origin);
  }

  box(c: THREE.Vector3, size: THREE.Vector3, opts: { rotY?: number; noStand?: boolean } = {}) {
    const body = this.physics.box(this.w(c), size, opts.rotY ?? 0);
    if (opts.noStand) this.physics.noStand.add(body.collider(0).handle);
  }

  cylinder(c: THREE.Vector3, r: number, h: number, noStand = false, ignoreCamera = false) {
    const body = this.physics.cylinder(this.w(c), r, h);
    if (noStand) this.physics.noStand.add(body.collider(0).handle);
    if (ignoreCamera) this.physics.cameraIgnore.add(body.collider(0).handle);
  }

  /** A seated or kneeling person: solid, and nobody stands on them. */
  person(p: THREE.Vector3, h = 1.2, r = 0.32) {
    this.cylinder(V(p.x, p.y + h / 2, p.z), r, h, true, true);
  }

  /** Interaction point (local position) that marks a mala key when used. */
  target(key: string | null, local: THREE.Vector3, range: number, label: string | (() => string), button: string, act: () => void, info?: Panel) {
    const lab = typeof label === 'string' ? () => label : label;
    this.targets.push({
      kind: 'place',
      pos: this.w(local),
      range,
      label: lab,
      button: () => button,
      info,
      act: () => {
        if (key) this.ctx.discover(key);
        act();
      },
    });
  }

  /**
   * The hall itself: stone floor, painted walls with frieze bands, a dark beamed ceiling.
   * `L` along X (door at +X), `W` along Z, `H` high. Colliders for floor and walls.
   */
  shell(L: number, W: number, H: number, { wall = '#7d2a22', floor = '#8a8072', door = 3.2 } = {}) {
    const b = new Batch();
    const r = rng(L * 7 + W);
    for (let x = -L / 2; x < L / 2 - 0.01; x += 3) {
      for (let z = -W / 2; z < W / 2 - 0.01; z += 3) {
        const sx = Math.min(3, L / 2 - x);
        const sz = Math.min(3, W / 2 - z);
        b.add(new THREE.BoxGeometry(sx - 0.06, 0.2, sz - 0.06), new THREE.Color(floor).offsetHSL(0, 0, (r() - 0.5) * 0.06), { at: V(x + sx / 2, -0.1, z + sz / 2), vary: 0 });
      }
    }
    b.add(new THREE.BoxGeometry(L, H, 1), wall, { at: V(0, H / 2, -W / 2 - 0.5), vary: 0.02 });
    b.add(new THREE.BoxGeometry(L, H, 1), wall, { at: V(0, H / 2, W / 2 + 0.5), vary: 0.02 });
    b.add(new THREE.BoxGeometry(1, H, W), wall, { at: V(-L / 2 - 0.5, H / 2, 0), vary: 0.02 });
    // Entrance wall with the doorway (the door itself stays shut behind you: the way out).
    const side = (W - door) / 2;
    for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(1, H, side), wall, { at: V(L / 2 + 0.5, H / 2, s * (door / 2 + side / 2)), vary: 0.02 });
    b.add(new THREE.BoxGeometry(1, H - 3.6, door), wall, { at: V(L / 2 + 0.5, 3.6 + (H - 3.6) / 2, 0) });
    b.add(new THREE.BoxGeometry(0.3, 3.6, door), COLORS.maroonLight, { at: V(L / 2 + 0.3, 1.8, 0), vary: 0.04 });
    b.add(new THREE.BoxGeometry(0.4, 0.35, door + 0.8), COLORS.woodDark, { at: V(L / 2 - 0.1, 3.75, 0) });
    // Light from outside around the door edges.
    const crack = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 3.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.0, 1.7), toneMapped: false }));
    crack.position.set(L / 2 + 0.14, 1.75, 0);
    crack.rotation.y = -Math.PI / 2;
    this.group.add(crack);
    for (const z of [-W / 2 + 0.05, W / 2 - 0.05]) {
      b.add(new THREE.BoxGeometry(L, Math.min(0.5, H * 0.04), 0.1), COLORS.gold, { at: V(0, H * 0.47, z) });
      b.add(new THREE.BoxGeometry(L, Math.min(0.25, H * 0.02), 0.12), COLORS.blue, { at: V(0, H * 0.47 - 0.4, z) });
      b.add(new THREE.BoxGeometry(L, 0.9, 0.08), COLORS.green, { at: V(0, 0.45, z) });
    }
    b.add(new THREE.BoxGeometry(L, 0.6, W), '#2e1d18', { at: V(0, H, 0) });
    for (let x = -L / 2 + 2; x < L / 2; x += 4) b.add(new THREE.BoxGeometry(0.5, 0.45, W), '#4a2a1e', { at: V(x, H - 0.5, 0) });
    const mesh = b.build();
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.box(V(0, -0.5, 0), V(L + 2, 1, W + 2));
    this.box(V(0, H / 2, -W / 2 - 0.5), V(L + 2, H, 1));
    this.box(V(0, H / 2, W / 2 + 0.5), V(L + 2, H, 1));
    this.box(V(-L / 2 - 0.5, H / 2, 0), V(1, H, W));
    this.box(V(L / 2 + 0.5, H / 2, 0), V(1, H, W));
    this.box(V(0, H + 0.3, 0), V(L, 0.6, W));
  }

  /** Two rows of maroon pillars with painted brackets and brocade banners. */
  pillars(xs: number[], zs: number[], H: number) {
    const b = new Batch();
    const cols = ['#d4a23a', '#c0392b', '#2f8a78', '#1d4e89', '#f2ede4'];
    for (const x of xs) {
      for (const z of zs) {
        b.add(jitter(new THREE.BoxGeometry(0.8, H - 1, 0.8, 1, 4, 1), 0.02, x + z), '#8e3328', { at: V(x, (H - 1) / 2, z) });
        b.add(new THREE.BoxGeometry(1.5, 0.45, 1.5), '#2f8a78', { at: V(x, H - 2.1, z) });
        b.add(new THREE.BoxGeometry(3.0, 0.45, 1.1), '#c0392b', { at: V(x, H - 1.55, z) });
        b.add(new THREE.BoxGeometry(1.3, 0.28, 1.3), COLORS.blue, { at: V(x, H - 2.45, z) });
        for (let k = 0; k < 5; k++) b.add(new THREE.CylinderGeometry(0.38, 0.38, 0.66, 10, 1, true), cols[k], { at: V(x + 1.0, H - 3.3 - k * 0.68, z) });
        this.cylinder(V(x, (H - 1) / 2, z), 0.5, H - 1);
      }
    }
    this.group.add(b.build());
  }

  /** A row of lit butter lamps; only every `lightEvery`-th casts real light. */
  lampRow(c: THREE.Vector3, n: number, along: 'x' | 'z', spacing = 0.55, lightEvery = 8) {
    for (let i = 0; i < n; i++) {
      const l = new ButterLamp(this.glow, i);
      const o = (i - (n - 1) / 2) * spacing;
      l.group.position.set(c.x + (along === 'x' ? o : 0), c.y, c.z + (along === 'z' ? o : 0));
      if (i % lightEvery !== Math.floor(lightEvery / 2)) l.group.remove(l.light);
      l.ignite(-10);
      this.group.add(l.group);
      this.lamps.push(l);
    }
  }

  /** Daylight shafts from high windows: a spotlight plus a faint visible beam. */
  shafts(points: [number, number][], H: number, shadows = 2) {
    const dir = V(0.25, -1, 0.1).normalize();
    const mat = new THREE.MeshBasicMaterial({ color: '#ffe2b0', transparent: true, opacity: 0.035, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    points.forEach(([x, z], i) => {
      const top = V(x, H - 0.5, z);
      const spot = new THREE.SpotLight('#ffd9a8', 900, 45, 0.32, 0.7, 1.4);
      spot.position.copy(top);
      spot.target.position.copy(top).addScaledVector(dir, H);
      spot.castShadow = i < shadows;
      spot.shadow.mapSize.set(1024, 1024);
      this.group.add(spot, spot.target);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 3.6, H * 1.02, 16, 1, true), mat);
      shaft.position.copy(top).addScaledVector(dir, (H * 1.02) / 2);
      shaft.quaternion.setFromUnitVectors(V(0, 1, 0), dir.clone().negate());
      this.group.add(shaft);
    });
  }

  light(color: THREE.ColorRepresentation, intensity: number, at: THREE.Vector3, range = 22, decay = 1.6) {
    const p = new THREE.PointLight(color, intensity, range, decay);
    p.position.copy(at);
    this.group.add(p);
    return p;
  }

  update(now: number, reduced: boolean) {
    for (const l of this.lamps) l.update(now, reduced);
  }
}

/** Seated buddha figure built from simple forms, facing +Z: lotus seat, robe, ushnisha, halo. */
export function buddha(body: string, robe: string, opts: { bowl?: boolean } = {}) {
  const b = new Batch();
  const gold = new Batch();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    gold.add(new THREE.ConeGeometry(0.32, 0.6, 4).rotateZ(Math.PI).rotateX(-0.5).rotateY(-a), COLORS.gold, { at: V(Math.sin(a) * 1.35, 0.35, Math.cos(a) * 1.35) });
  }
  gold.add(new THREE.CylinderGeometry(1.5, 1.7, 0.55, 16), COLORS.gold, { at: V(0, 0.27, 0) });
  b.add(new THREE.SphereGeometry(1, 12, 8).scale(1.45, 0.42, 0.95), robe, { at: V(0, 0.92, 0.15) });
  b.add(new THREE.CylinderGeometry(0.55, 0.85, 1.35, 12).scale(1, 1, 0.75), robe, { at: V(0, 1.75, 0) });
  for (const s of [-1, 1]) b.add(new THREE.SphereGeometry(0.33, 10, 8).scale(1, 1.6, 1), robe, { at: V(s * 0.78, 1.95, 0.05) });
  for (const s of [-1, 1]) b.add(new THREE.SphereGeometry(0.22, 8, 6).scale(1.2, 0.9, 1.6), body, { at: V(s * 0.45, 1.12, 0.62) });
  b.add(new THREE.CylinderGeometry(0.18, 0.2, 0.28, 10), body, { at: V(0, 2.52, 0) });
  b.add(new THREE.SphereGeometry(0.42, 14, 10).scale(1, 1.15, 1), body, { at: V(0, 2.98, 0) });
  b.add(new THREE.SphereGeometry(0.17, 10, 8), '#1d2a55', { at: V(0, 3.48, -0.02) });
  for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.06, 0.42, 0.14), body, { at: V(s * 0.42, 2.86, 0) });
  if (opts.bowl) b.add(new THREE.CylinderGeometry(0.28, 0.18, 0.2, 10), '#26619c', { at: V(0, 1.22, 0.55) });
  gold.add(new THREE.TorusGeometry(0.75, 0.07, 6, 24), COLORS.gold, { at: V(0, 3.0, -0.55) });
  gold.add(new THREE.TorusGeometry(1.75, 0.09, 6, 32).scale(1, 1.25, 1), COLORS.gold, { at: V(0, 2.1, -0.75) });
  const g = new THREE.Group();
  g.add(b.build(), gold.build(FLAT_GOLD));
  return g;
}

/** A canvas texture. */
export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** A framed photograph placeholder on a wall, facing +Z, until Jigme's photos are added. */
export function photoFrame(w: number, h: number, caption: string) {
  const g = new THREE.Group();
  const b = new Batch();
  b.add(new THREE.BoxGeometry(w + 0.4, h + 0.4, 0.12), '#3a2418');
  b.add(new THREE.BoxGeometry(w + 0.2, 0.16, 0.16), COLORS.gold, { at: V(0, h / 2 + 0.3, 0) });
  g.add(b.build());
  const tex = canvasTex(320, Math.round((320 * h) / w), (c) => {
    const W = c.canvas.width;
    const H = c.canvas.height;
    c.fillStyle = '#d9c9a8';
    c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(90, 60, 40, 0.35)';
    c.lineWidth = 3;
    c.strokeRect(16, 16, W - 32, H - 32);
    c.fillStyle = 'rgba(70, 45, 30, 0.75)';
    c.textAlign = 'center';
    c.font = 'italic 22px Georgia, serif';
    c.fillText(caption, W / 2, H / 2);
    c.font = '15px system-ui, sans-serif';
    c.fillText('photo coming soon', W / 2, H / 2 + 28);
  });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.15 }));
  p.position.z = 0.07;
  g.add(p);
  return g;
}
