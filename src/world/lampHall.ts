import * as THREE from 'three';
import { LAMP_HALL } from '../layout';
import type { Physics } from '../physics';
import { friezeTexture, radialSprite } from '../textures';
import { gold, maroon, whitewash } from './environment';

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
      [0.0, 0.0],
      [0.13, 0.0],
      [0.14, 0.02],
      [0.05, 0.05],
      [0.04, 0.2],
      [0.09, 0.24],
      [0.17, 0.3],
      [0.19, 0.38],
      [0.17, 0.38],
      [0.15, 0.32],
      [0.0, 0.31],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 24), gold());
    bowl.castShadow = true;
    const butter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.01, 20),
      new THREE.MeshStandardMaterial({ color: '#f1e1a6', roughness: 0.6 }),
    );
    butter.position.y = 0.355;
    const wick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.05, 6),
      new THREE.MeshBasicMaterial({ color: '#2a2018' }),
    );
    wick.position.y = 0.38;
    this.flame = new THREE.Mesh(
      new THREE.SphereGeometry(0.03, 12, 8),
      new THREE.MeshBasicMaterial({ color: '#ffd27a', toneMapped: false }),
    );
    this.flame.scale.set(1, 2.4, 1);
    this.flame.position.y = 0.44;
    this.flame.visible = false;
    this.glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: '#ffb347',
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0,
      }),
    );
    this.glow.scale.setScalar(0.55);
    this.glow.position.y = 0.45;
    // Lights exist from the start at zero intensity, so lighting a lamp never recompiles shaders.
    this.light = new THREE.PointLight('#ffae55', 0, 7, 1.6);
    this.light.position.y = 0.55;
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
    const flicker = reducedMotion
      ? 1
      : 0.86 + Math.sin(s * 13.1) * 0.05 + Math.sin(s * 7.3 + 1.7) * 0.06 + Math.sin(s * 23.9) * 0.03;
    this.flame.scale.set(grow, 2.4 * grow * flicker, grow);
    this.flame.position.x = reducedMotion ? 0 : Math.sin(s * 3.1) * 0.006;
    (this.glow.material as THREE.SpriteMaterial).opacity = 0.75 * grow * flicker;
    this.light.intensity = 2.2 * grow * flicker;
  }
}

export interface LampHall {
  lamps: ButterLamp[];
  screen: THREE.Vector3;
  incense: { update(dt: number): void };
  doorway: THREE.Vector3;
}

export function buildLampHall(scene: THREE.Scene, physics: Physics): LampHall {
  const { x: cx, z: cz, width: W, depth: D, height: H } = LAMP_HALL;
  const T = 0.6; // wall thickness
  const doorW = 2.4;
  const doorH = 3.0;
  const hall = new THREE.Group();
  hall.position.set(cx, 0, cz);
  scene.add(hall);
  const white = whitewash();
  const addBox = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    collide = true,
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    hall.add(m);
    if (collide) physics.box(new THREE.Vector3(cx + x, y, cz + z), new THREE.Vector3(w, h, d));
    return m;
  };

  // Walls. Tibetan walls taper slightly; we suggest it with a wider plinth.
  addBox(0, H / 2, -D / 2 + T / 2, W, H, T, white); // north (back)
  addBox(-W / 2 + T / 2, H / 2, 0, T, H, D, white); // west
  addBox(W / 2 - T / 2, H / 2, 0, T, H, D, white); // east
  const side = (W - doorW) / 2;
  addBox(-W / 2 + side / 2, H / 2, D / 2 - T / 2, side, H, T, white); // south left
  addBox(W / 2 - side / 2, H / 2, D / 2 - T / 2, side, H, T, white); // south right
  addBox(0, (H + doorH) / 2, D / 2 - T / 2, doorW, H - doorH, T, white, false); // over the door
  addBox(0, 0.12, 0, W + 0.6, 0.24, D + 0.6, new THREE.MeshStandardMaterial({ color: '#d9d1c2' }), false);

  // Door frame: dark lintel and maroon door leaves swung open.
  const dark = new THREE.MeshStandardMaterial({ color: '#3a2418', roughness: 0.8 });
  addBox(0, doorH + 0.15, D / 2 + 0.05, doorW + 0.8, 0.3, 0.3, dark, false);
  addBox(-doorW / 2 - 0.12, doorH / 2, D / 2 + 0.02, 0.2, doorH, 0.25, dark, false);
  addBox(doorW / 2 + 0.12, doorH / 2, D / 2 + 0.02, 0.2, doorH, 0.25, dark, false);
  const leafL = addBox(0, 0, 0, 0.12, doorH - 0.1, doorW / 2, maroon(), false);
  leafL.position.set(-doorW / 2 - 0.05, doorH / 2, D / 2 - T - 0.6);
  const leafR = leafL.clone();
  leafR.position.x = doorW / 2 + 0.05;
  hall.add(leafR);

  // Black window frames, a Tibetan signature: trapezoids around small windows.
  const winMat = new THREE.MeshStandardMaterial({ color: '#1d1714', roughness: 0.9 });
  for (const wx of [-3.4, 3.4]) {
    const frameGeo = new THREE.CylinderGeometry(0.55, 0.75, 1.5, 4, 1).rotateY(Math.PI / 4);
    const frame = new THREE.Mesh(frameGeo, winMat);
    frame.scale.set(1, 1, 0.12);
    frame.position.set(wx, 2.3, D / 2 + 0.02);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.8), new THREE.MeshStandardMaterial({ color: '#3b2a1a' }));
    glass.position.set(wx, 2.3, D / 2 + 0.07);
    hall.add(frame, glass);
  }

  // Frieze band, roof and gold trim.
  const fr = friezeTexture();
  fr.repeat.set(6, 1);
  const frieze = new THREE.Mesh(
    new THREE.BoxGeometry(W + 0.08, 0.8, D + 0.08),
    new THREE.MeshStandardMaterial({ map: fr, roughness: 0.9 }),
  );
  frieze.position.y = H + 0.4;
  hall.add(frieze);
  addBox(0, H + 0.95, 0, W + 0.9, 0.3, D + 0.9, new THREE.MeshStandardMaterial({ color: '#6f5a48' }), false);
  addBox(0, H + 1.14, 0, W + 1.1, 0.08, D + 1.1, gold(), false);
  // Gold victory banners (gyaltsen) on the front roof corners.
  for (const gx of [-W / 2, W / 2]) {
    const ban = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.9, 10), gold());
    ban.position.set(gx, H + 1.65, D / 2);
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), gold());
    top.position.set(gx, H + 2.18, D / 2);
    ban.castShadow = true;
    hall.add(ban, top);
  }

  // Interior: wooden floor, a maroon pillar, the altar against the back wall.
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(W - 2 * T, D - 2 * T),
    new THREE.MeshStandardMaterial({ color: '#7a4b2c', roughness: 0.85 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.25;
  floor.receiveShadow = true;
  hall.add(floor);
  physics.box(new THREE.Vector3(cx, 0.12, cz), new THREE.Vector3(W, 0.25, D)); // step up into the hall

  const pillarMat = new THREE.MeshStandardMaterial({ color: '#8a2a20', roughness: 0.7 });
  for (const px of [-2, 2]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, H - 0.25, 12), pillarMat);
    pillar.position.set(px, 0.25 + (H - 0.25) / 2, 0.6);
    const capital = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.25, 0.35), gold());
    capital.position.set(px, H - 0.15, 0.6);
    pillar.castShadow = true;
    hall.add(pillar, capital);
    physics.cylinder(new THREE.Vector3(cx + px, H / 2, cz + 0.6), 0.22, H);
  }

  const altarZ = -D / 2 + T + 0.5;
  addBox(0, 0.25 + 0.45, altarZ, 6.2, 0.9, 0.9, new THREE.MeshStandardMaterial({ color: '#6b2a1c', roughness: 0.7 }));
  addBox(0, 1.17, altarZ, 6.4, 0.06, 1.0, gold(), false);
  // A yellow cloth hanging from the altar front.
  const cloth = new THREE.Mesh(
    new THREE.PlaneGeometry(6.0, 0.55),
    new THREE.MeshStandardMaterial({ color: '#d9a821', roughness: 0.9, side: THREE.DoubleSide }),
  );
  cloth.position.set(0, 0.9, altarZ + 0.46);
  hall.add(cloth);
  // Maroon brocade on the back wall behind the lamps.
  const brocade = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 2.4),
    new THREE.MeshStandardMaterial({ color: '#6e1e17', roughness: 0.8 }),
  );
  brocade.position.set(0, 2.5, -D / 2 + T + 0.01);
  hall.add(brocade);

  const glowTex = radialSprite('rgba(255,220,150,1)', 'rgba(255,160,60,0)');
  const lamps: ButterLamp[] = [];
  const xs = [-2.25, -0.75, 0.75, 2.25];
  xs.forEach((x, i) => {
    const lamp = new ButterLamp(glowTex, i);
    lamp.group.position.set(x, 1.2, altarZ);
    hall.add(lamp.group);
    lamps.push(lamp);
  });

  // The screen on the east wall, where Anatomy Type can be played.
  const screenGroup = new THREE.Group();
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 1.7), dark);
  const display = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.88),
    new THREE.MeshBasicMaterial({ map: screenTexture(), toneMapped: false }),
  );
  display.rotation.y = -Math.PI / 2;
  display.position.x = -0.05;
  screenGroup.add(bezel, display);
  screenGroup.position.set(W / 2 - T - 0.05, 1.8, 0.6);
  hall.add(screenGroup);

  // Juniper incense burner (sangkhang) beside the door, with rising smoke.
  const burner = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 1.0, 12), white);
  base.position.y = 0.5;
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.35, 12, 1, true), maroon());
  bowl.position.y = 1.15;
  burner.add(base, bowl);
  burner.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.castShadow = true) : null));
  burner.position.set(W / 2 + 1.6, 0, D / 2 + 1.6);
  hall.add(burner);
  physics.cylinder(new THREE.Vector3(cx + W / 2 + 1.6, 0.6, cz + D / 2 + 1.6), 0.6, 1.2);
  const incense = smoke(hall, new THREE.Vector3(W / 2 + 1.6, 1.3, D / 2 + 1.6));

  return {
    lamps,
    screen: new THREE.Vector3(cx + W / 2 - T - 0.8, 1.2, cz + 0.6),
    incense,
    doorway: new THREE.Vector3(cx, 0, cz + D / 2 + 1.2),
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
  ctx.fillStyle = '#c9962e';
  ctx.fillText('Press E / tap to play', 256, 190);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function smoke(parent: THREE.Object3D, origin: THREE.Vector3) {
  const tex = radialSprite('rgba(235,232,225,0.55)', 'rgba(235,232,225,0)');
  const puffs: { s: THREE.Sprite; age: number; life: number; drift: number }[] = [];
  for (let i = 0; i < 14; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    parent.add(s);
    puffs.push({ s, age: (i / 14) * 6, life: 6, drift: Math.random() * Math.PI * 2 });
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
        p.s.position.set(
          origin.x + Math.sin(p.drift + k * 3) * 0.25 + k * 1.2,
          origin.y + k * 4.5,
          origin.z + Math.cos(p.drift + k * 2) * 0.2 - k * 0.6,
        );
        p.s.scale.setScalar(0.4 + k * 2.2);
        (p.s.material as THREE.SpriteMaterial).opacity = Math.sin(Math.PI * k) * 0.5;
      }
    },
  };
}
