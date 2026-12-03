import * as THREE from 'three';
import { CHAPTERS, TEMPLE } from '../content';
import { Figure } from '../characters';
import { Batch, COLORS, rng } from '../lowpoly';
import type { Physics } from '../physics';
import { artUrl, painting } from '../world/signs';
import { RoomKit, V, buddha, canvasTex, photoFrame, type Room, type RoomCtx } from './kit';

// Inside: 64 m long (X), 44 m wide (Z), 14 m high; the temple outside is about 22 m square.
// The door is at +X (east, as outside); the main shrine at the far west end.
const L = 64;
const W = 44;
const H = 14;
/** The mandala is on the left (+Z) as you walk in facing the shrine (west). */
const MANDALA = V(-4, 0, 13);
const MANDALA_SIZE = 5.6;

/**
 * The temple interior ("bigger on the inside"): Shakyamuni at the far end with rows of lamps,
 * the assembly chanting in rows either side of the aisle, the sand mandala wing on the left
 * and the Medicine Buddha chapel on the right, family photographs on the wall.
 */
export function buildTemple(origin: THREE.Vector3, physics: Physics, ctx: RoomCtx & { summary(): string }): Room {
  const k = new RoomKit(origin, physics, ctx, '#3a2620', '#6a4632', 0.009);
  const g = k.group;
  k.shell(L, W, H);
  k.pillars([-22, -16, -10, -4, 2, 8, 14, 20, 26], [-6, 6], H);

  // Carpet aisle from the door to the shrine.
  const b = new Batch();
  b.add(new THREE.BoxGeometry(L - 10, 0.04, 2.6), COLORS.maroon, { at: V(3, 0.02, 0) });
  for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(L - 10, 0.05, 0.22), COLORS.gold, { at: V(3, 0.03, s * 1.4) });

  // ---- Light: warm fill, daylight shafts from the clerestory, lamp glow along the sides.
  k.scene.add(new THREE.HemisphereLight('#c8a48a', '#4a2a1e', 1.25));
  k.shafts([[-16, -9], [-3, 5], [9, -4], [19, 9]], H);
  for (let x = -L / 2 + 12; x <= L / 2 - 6; x += 12) for (const z of [-11, 11]) k.light('#ffb060', 70, V(x, 5, z));

  // ---- Main shrine: Shakyamuni, with two smaller buddhas, and rows of lamps.
  const sx = -L / 2 + 5;
  b.add(new THREE.BoxGeometry(6, 1.2, 18), '#5a2a1e', { at: V(sx, 0.6, 0) });
  b.add(new THREE.BoxGeometry(4, 1.2, 16), COLORS.maroon, { at: V(sx - 1, 1.8, 0) });
  b.add(new THREE.BoxGeometry(6.2, 0.15, 18.2), COLORS.gold, { at: V(sx, 1.25, 0) });
  b.add(new THREE.BoxGeometry(1.0, 1.0, 12), COLORS.woodDark, { at: V(sx + 3.6, 0.5, 0) }); // lamp table
  k.box(V(sx, 1.6, 0), V(6, 3.2, 18), { noStand: true });
  k.box(V(sx + 3.6, 0.5, 0), V(1.0, 1.0, 12), { noStand: true });
  const shakya = buddha(COLORS.gold, '#c9962f');
  shakya.scale.setScalar(2.2);
  shakya.position.set(sx - 1, 2.4, 0);
  shakya.rotation.y = Math.PI / 2;
  g.add(shakya);
  for (const z of [-6, 6]) {
    const s = buddha(COLORS.gold, '#c9962f');
    s.scale.setScalar(1.2);
    s.position.set(sx - 1, 2.4, z);
    s.rotation.y = Math.PI / 2;
    g.add(s);
  }
  k.lampRow(V(sx + 3.6, 1.0, 0), 20, 'z');
  for (const z of [-3, 3]) k.light('#ffb35a', 60, V(sx + 5, 3, z), 30, 2);
  k.target('shakyamuni', V(sx + 5.4, 1.1, 0), 3.5, 'The Buddha Shakyamuni', 'About', () => ctx.openPanel(TEMPLE.shakyamuni));

  // ---- The assembly: monks in rows facing each other across the aisle, chanting.
  const monks: Figure[] = [];
  const seat = (kind: 'monk' | 'novice', p: THREE.Vector3, yaw: number, clip: string, pingPong = false) => {
    const f = new Figure(kind);
    f.root.position.copy(p);
    f.root.rotation.y = yaw;
    f.pose(clip, { fade: 0.01, speed: 0.85 + Math.random() * 0.3, pingPong });
    g.add(f.root);
    monks.push(f);
    return f;
  };
  for (let row = 0; row < 2; row++) {
    for (const side of [-1, 1]) {
      const z = side * (2.1 + row * 1.9);
      b.add(new THREE.BoxGeometry(12, 0.42, 1.0), COLORS.maroon, { at: V(-6, 0.21, z + side * 0.25) });
      b.add(new THREE.BoxGeometry(12, 0.08, 1.05), COLORS.red, { at: V(-6, 0.45, z + side * 0.25) });
      b.add(new THREE.BoxGeometry(11, 0.4, 0.42), '#3a2418', { at: V(-6, 0.2, z - side * 0.75) }); // low table
      for (let i = 0; i < 5; i++) {
        seat(row === 1 && i % 2 ? 'novice' : 'monk', V(-11 + i * 2.4 + (row % 2) * 0.6, 0, z), side < 0 ? 0 : Math.PI, 'Sitting_Idle_Loop');
        b.add(new THREE.BoxGeometry(0.46, 0.03, 0.13), '#efe2c0', { at: V(-11 + i * 2.4 + (row % 2) * 0.6, 0.42, z - side * 0.75), seed: 3 });
      }
      k.box(V(-6, 0.65, z - side * 0.1), V(12, 1.3, 1.7), { noStand: true });
    }
  }
  k.target(null, V(-6, 1.1, 0), 3, 'The assembly', 'About', () => ctx.openPanel(TEMPLE.enter));

  // ---- Roots: photographs on the south wall beside the shrine.
  const captions = ['Family', 'Family', 'Our monastery', 'Bodh Gaya', 'Bodh Gaya'];
  captions.forEach((c, i) => {
    const f = photoFrame(2.4, 1.8, c);
    f.position.set(-26 + i * 3.2, 3.8 + (i % 2) * 0.4, W / 2 - 0.1);
    f.rotation.y = Math.PI;
    g.add(f);
  });
  k.target('family', V(-23, 1.1, W / 2 - 2), 3.6, 'Family photographs', 'About', () => ctx.openPanel(TEMPLE.family));
  k.target('bodhgaya', V(-14, 1.1, W / 2 - 2), 3.6, 'Bodh Gaya', 'About', () => ctx.openPanel(TEMPLE.bodhgaya));

  // ---- Mandala wing (+Z): a table where four monks lay the sand from the center outward.
  const M = MANDALA;
  b.add(new THREE.BoxGeometry(6.4, 0.4, 6.4), '#5a2a1e', { at: V(M.x, 0.2, M.z) });
  b.add(new THREE.BoxGeometry(6.7, 0.1, 6.7), COLORS.gold, { at: V(M.x, 0.42, M.z) });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    b.add(new THREE.BoxGeometry(0.9, 0.12, 0.9), COLORS.maroonLight, { at: V(M.x + Math.cos(a) * 3.7, 0.06, M.z + Math.sin(a) * 3.7) });
  }
  k.box(V(M.x, 0.25, M.z), V(6.7, 0.5, 6.7), { noStand: true });
  const mandala = sandMandala();
  mandala.mesh.position.set(M.x, 0.475, M.z);
  g.add(mandala.mesh, mandala.pile);
  mandala.pile.position.set(M.x, 0.475, M.z);
  // Directions: +X east (white), +Z south (yellow), -X west (red), -Z north (green).
  const dirs = [V(1, 0, 0), V(0, 0, 1), V(-1, 0, 0), V(0, 0, -1)];
  const sandCols = ['#f4f1ea', '#f2c230', '#d6402f', '#3c9a5f'];
  const pourers = dirs.map((d) => {
    const p = M.clone().addScaledVector(d, 3.7);
    return seat('monk', p, Math.atan2(-d.x, -d.z), 'Kneel_Loop', true);
  });
  for (const p of pourers) k.person(p.root.position, 1.0, 0.35);
  const grains = new Grains(dirs, sandCols);
  g.add(grains.mesh);
  k.lampRow(V(M.x + 4.6, 0, M.z), 7, 'z');
  let progress = 0.55;
  let sweep = -1; // -1: not sweeping; 0..1 sweeping; >1 swept
  let restartIn = 0;
  k.target(
    'mandala',
    V(M.x, 1.1, M.z - 4.4),
    3.2,
    () => (progress >= 1 && sweep < 0 ? 'Sweep the mandala' : 'The sand mandala'),
    'About',
    () => {
      if (progress >= 1 && sweep < 0) {
        ctx.discover('sweep');
        sweep = 0;
        ctx.sound.bowl(k.w(M).setY(1.5), 0.7);
        window.setTimeout(() => {
          const end = { ...TEMPLE.end, body: [...TEMPLE.end.body, ctx.summary()] };
          ctx.openPanel(end);
        }, 5200);
      } else if (sweep >= 0) ctx.openPanel(TEMPLE.mandala);
      else ctx.openPanel({ ...TEMPLE.mandala, body: [...TEMPLE.mandala.body, ...TEMPLE.mandalaWorking.body] });
    },
  );

  // ---- Medicine Buddha chapel (-Z): lapis light, the Medicine Buddha, the medical paintings.
  const wallZ = -W / 2 + 0.1;
  b.add(new THREE.BoxGeometry(10, 1.2, 4), '#2a3d6b', { at: V(-6, 0.6, wallZ + 3) });
  b.add(new THREE.BoxGeometry(10.2, 0.1, 4.2), COLORS.gold, { at: V(-6, 1.22, wallZ + 3) });
  k.box(V(-6, 2, wallZ + 3), V(10, 4, 4), { noStand: true });
  const mb = buddha('#2f5fb3', '#b5452c', { bowl: true });
  mb.scale.setScalar(1.9);
  mb.position.set(-6, 1.2, wallZ + 3);
  g.add(mb);
  k.light('#6f9cff', 160, V(-6, 5, -14), 22, 1.8);
  [-24, -19, -14, 2, 7, 12].forEach((x, i) => {
    const p = painting(artUrl(`blue-beryl-${i + 1}`), 2.6, 3.4);
    p.position.set(x, 4.2, wallZ);
    g.add(p);
  });
  b.add(new THREE.BoxGeometry(6, 0.5, 0.8), COLORS.woodDark, { at: V(-6, 0.25, wallZ + 5.9) });
  k.box(V(-6, 0.25, wallZ + 5.9), V(6, 0.5, 0.8));
  k.lampRow(V(-6, 0.5, wallZ + 5.9), 9, 'x');
  for (const x of [-20, 8]) {
    b.add(new THREE.BoxGeometry(6, 3, 0.8), '#3a2418', { at: V(x, 1.5, wallZ + 0.5) });
    k.box(V(x, 1.5, wallZ + 0.5), V(6, 3, 0.8));
    for (let j = 0; j < 15; j++) {
      b.add(new THREE.CylinderGeometry(0.16, 0.16, 0.38, 6), ['#d4a23a', '#3c9a5f', '#c0392b', '#f2ede4'][j % 4], {
        at: V(x - 2.4 + (j % 5) * 1.2, 0.6 + Math.floor(j / 5) * 1, wallZ + 0.95),
      });
    }
  }
  k.target('medicineBuddha', V(-6, 1.1, wallZ + 7.2), 3.4, 'The Medicine Buddha', 'About', () => ctx.openPanel(TEMPLE.medicineBuddha));
  for (const x of [-19, 7]) k.target('blueBeryl', V(x, 1.1, wallZ + 2.2), 4, 'The medical paintings', 'About', () => ctx.openPanel(TEMPLE.blueBeryl));

  const shell = b.build();
  shell.receiveShadow = true;
  g.add(shell);

  return {
    scene: k.scene,
    spawn: k.w(V(L / 2 - 3, 0, 0)),
    facing: -Math.PI / 2,
    exit: k.w(V(L / 2 - 1.2, 1.1, 0)),
    chant: k.w(V(-6, 1.4, 0)),
    targets: k.targets,
    debug: { complete: () => void (progress = 1) },
    onEnter(first) {
      ctx.discover('temple');
      if (first) ctx.toast(`${CHAPTERS[0].title}: the sand mandala is on your left, the Medicine Buddha on your right.`, 5000);
    },
    update(dt, now, _player, reduced) {
      k.update(now, reduced);
      for (const m of monks) m.animate(dt, 0, reduced);
      if (sweep < 0) {
        progress = Math.min(1, progress + dt * 0.01);
        if (progress >= 1 && !grains.done) {
          grains.done = true;
          ctx.toast('The mandala is complete.', 3500);
        }
      } else if (sweep <= 1) {
        sweep = Math.min(1.0001, sweep + dt / 4.5);
        if (sweep > 1) restartIn = 25;
      } else if ((restartIn -= dt) <= 0) {
        // The monks begin a new one.
        sweep = -1;
        progress = 0.06;
        grains.done = false;
      }
      mandala.set(progress, Math.max(0, Math.min(1, sweep)));
      grains.update(dt, progress * (MANDALA_SIZE / 2), M, sweep < 0 && progress < 1, reduced);
    },
  };
}

/**
 * The sand mandala: the whole design drawn once, revealed from the center outward by a shader
 * (`reveal`), and swept from the rim inward into a pile at the center (`sweep`).
 */
function sandMandala() {
  const tex = mandalaTexture();
  const uniforms = { uReveal: { value: 0.5 }, uSweep: { value: 0 }, uBoard: { value: new THREE.Color('#cdbd9c') }, uSwept: { value: new THREE.Color('#9a8774') } };
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 1 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uReveal;\nuniform float uSweep;\nuniform vec3 uBoard;\nuniform vec3 uSwept;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float rr = length(vMapUv - 0.5) * 2.0;
        // Chalk guide lines on the bare board beyond the sand.
        vec3 board = uBoard * (0.92 + 0.08 * step(0.985, fract(rr * 6.0)));
        diffuseColor.rgb = mix(diffuseColor.rgb, board, smoothstep(uReveal - 0.01, uReveal + 0.01, rr));
        float edge = 1.45 * (1.0 - uSweep);
        // Swept from the rim inward: bare, sandy board beyond the moving edge.
        diffuseColor.rgb = mix(diffuseColor.rgb, uSwept, smoothstep(edge - 0.05, edge + 0.05, rr) * step(0.001, uSweep));`,
      );
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(MANDALA_SIZE, MANDALA_SIZE), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  const pileGeo = new THREE.ConeGeometry(0.42, 0.28, 9, 2);
  pileGeo.translate(0, 0.14, 0);
  const pile = new THREE.Mesh(pileGeo, new THREE.MeshStandardMaterial({ color: '#a89580', roughness: 1, flatShading: true }));
  pile.scale.setScalar(0.001);
  return {
    mesh,
    pile,
    set(reveal: number, sweep: number) {
      uniforms.uReveal.value = reveal * 1.02;
      uniforms.uSweep.value = sweep;
      pile.scale.setScalar(Math.max(0.001, sweep));
    },
  };
}

/** Thin streams of colored sand falling from each monk's funnel onto the growing edge. */
class Grains {
  mesh: THREE.InstancedMesh;
  done = false;
  private per = 18;
  private t: number[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();
  private p = new THREE.Vector3();

  constructor(private dirs: THREE.Vector3[], colors: string[]) {
    const n = dirs.length * this.per;
    this.mesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.018, 0), new THREE.MeshBasicMaterial(), n);
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      this.mesh.setColorAt(i, c.set(colors[Math.floor(i / this.per)]));
      this.t.push(Math.random());
    }
    this.mesh.frustumCulled = false;
  }

  update(dt: number, radius: number, center: THREE.Vector3, pouring: boolean, reduced: boolean) {
    const n = this.t.length;
    for (let i = 0; i < n; i++) {
      const d = this.dirs[Math.floor(i / this.per)];
      this.t[i] = (this.t[i] + dt * (reduced ? 0.6 : 1.2)) % 1;
      const k = this.t[i];
      // From the funnel tip, held over the edge in front of the monk, down to the sand.
      const tip = center.clone().addScaledVector(d, radius + 0.3).setY(0.78);
      const land = center.clone().addScaledVector(d, radius).setY(0.49);
      const side = new THREE.Vector3(-d.z, 0, d.x).multiplyScalar(((i * 37) % 11) / 11 - 0.5);
      this.p.lerpVectors(tip, land, k).addScaledVector(side, 0.25 * k);
      this.s.setScalar(pouring ? 1 : 0.0001);
      this.mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.s));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** A compassion mandala: rings of fire, vajras and lotus around a four-gated palace. */
function mandalaTexture() {
  return canvasTex(2048, 2048, (g) => {
    const S = 2048;
    const c = S / 2;
    g.fillStyle = '#cdbd9c';
    g.fillRect(0, 0, S, S);
    const ring = (r: number, w: number, col: string) => {
      g.lineWidth = w;
      g.strokeStyle = col;
      g.beginPath();
      g.arc(c, c, r, 0, Math.PI * 2);
      g.stroke();
    };
    const fire = ['#e8442e', '#f2a81d', '#e8442e', '#3a7bd5', '#3c9a5f'];
    for (let i = 0; i < 5; i++) ring(980 - i * 22, 22, fire[i]);
    ring(860, 50, '#23305e');
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      g.fillStyle = i % 2 ? '#f2c94c' : '#ffffff';
      g.beginPath();
      g.ellipse(c + Math.cos(a) * 860, c + Math.sin(a) * 860, 22, 12, a, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      g.fillStyle = i % 2 ? '#e86a8a' : '#f29bb0';
      g.beginPath();
      g.ellipse(c + Math.cos(a) * 780, c + Math.sin(a) * 780, 60, 30, a, 0, Math.PI * 2);
      g.fill();
    }
    ring(720, 30, '#3c9a5f');
    g.fillStyle = '#1d2a55';
    g.beginPath();
    g.arc(c, c, 700, 0, Math.PI * 2);
    g.fill();
    // The palace: quadrants in the colors of the directions (canvas right = east, down = south).
    const half = 470;
    const quad = ['#f4f1ea', '#f2c230', '#d6402f', '#3c9a5f'];
    for (let q = 0; q < 4; q++) {
      g.save();
      g.translate(c, c);
      g.rotate((q * Math.PI) / 2);
      g.fillStyle = quad[q];
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(half, -half);
      g.lineTo(half, half);
      g.closePath();
      g.fill();
      g.fillStyle = '#f2c94c';
      g.fillRect(half - 10, -110, 120, 220);
      g.fillStyle = quad[q];
      g.fillRect(half + 20, -70, 70, 140);
      g.restore();
    }
    for (const [w, col] of [[half * 2 + 40, '#e8442e'], [half * 2 + 10, '#f2c94c']] as const) {
      g.strokeStyle = col;
      g.lineWidth = 14;
      g.strokeRect(c - w / 2, c - w / 2, w, w);
    }
    g.fillStyle = '#2f5fb3';
    g.beginPath();
    g.arc(c, c, 260, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.fillStyle = '#f4f1ea';
      g.beginPath();
      g.ellipse(c + Math.cos(a) * 150, c + Math.sin(a) * 150, 90, 46, a, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#f2c94c';
    g.beginPath();
    g.arc(c, c, 70, 0, Math.PI * 2);
    g.fill();
    // Sand grain texture.
    const r = rng(5);
    for (let i = 0; i < 90000; i++) {
      g.fillStyle = `rgba(${r() > 0.5 ? 255 : 0},${r() > 0.5 ? 255 : 0},${r() > 0.5 ? 255 : 0},0.05)`;
      g.fillRect(r() * S, r() * S, 2, 2);
    }
  });
}
