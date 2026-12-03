import * as THREE from 'three';
import { LIBRARY, PROJECTS, TIMELINE, type Panel } from '../content';
import { Figure } from '../characters';
/** The seated pose sits this far behind its origin (at full scale). */
const SEAT_BACK = 0.3;
import { Batch, COLORS, rng } from '../lowpoly';
import type { Physics } from '../physics';
import { RoomKit, V, canvasTex, type Room, type RoomCtx } from './kit';

const L = 36;
const W = 20;
const H = 9;

const ms = TIMELINE.find((t) => t.short === 'Morgan Stanley')!;
const MORGAN: Panel = { kicker: 'Experience · AI automation', title: ms.title, body: [ms.body] };

/** One scroll per AI and engineering project, on lecterns down the middle of the hall. */
const SCROLLS: { key: string; short: string; panel: Panel }[] = [
  { key: 'scroll-cove', short: 'COVE', panel: PROJECTS[1] },
  { key: 'scroll-ms', short: 'Morgan Stanley', panel: MORGAN },
  { key: 'scroll-manglovo', short: 'Manglovo', panel: PROJECTS[4] },
  { key: 'scroll-tibetan', short: 'Tibetan tutor', panel: PROJECTS[3] },
  { key: 'scroll-monlam', short: 'Monlam review', panel: PROJECTS[5] },
];

/**
 * The library: shelves of cloth-wrapped pecha along the walls, a lectern for each project
 * scroll, and at the far end four scribes passing a page down the line (spec, requirements,
 * tests, checked), the shape of how COVE works.
 */
export function buildLibrary(origin: THREE.Vector3, physics: Physics, ctx: RoomCtx): Room {
  const k = new RoomKit(origin, physics, ctx, '#2a1d18', '#5a4030', 0.012);
  const g = k.group;
  k.shell(L, W, H, { wall: '#6e2a22', floor: '#6a4a32' });
  k.scene.add(new THREE.HemisphereLight('#e8c8a0', '#3a2418', 1.3));
  k.shafts([[-6, -3], [6, 3]], H, 1);
  for (const x of [-12, 0, 12]) k.light('#ffb766', 55, V(x, 5.5, 0), 22, 1.6);

  const b = new Batch();
  const r = rng(11);
  // ---- Pecha shelves along both long walls: pigeonholes of cloth-wrapped books.
  const cloth = ['#c0392b', '#d4a23a', '#e07b24', '#8e3328', '#2f7d4b', '#1d4e89'];
  for (const side of [-1, 1]) {
    const z = side * (W / 2 - 0.6);
    for (let x = -L / 2 + 2; x < L / 2 - 3; x += 4.2) {
      b.add(new THREE.BoxGeometry(3.8, 5.2, 1.0), COLORS.woodDark, { at: V(x + 1.9, 2.6, z) });
      k.box(V(x + 1.9, 2.6, z), V(3.8, 5.2, 1.0));
      for (let row = 0; row < 6; row++) {
        for (let col = 0; col < 5; col++) {
          if (r() < 0.12) continue;
          b.add(new THREE.BoxGeometry(0.62, 0.22 + r() * 0.1, 0.5), cloth[Math.floor(r() * cloth.length)], {
            at: V(x + 0.38 + col * 0.76, 0.35 + row * 0.82, z - side * 0.3),
            seed: row * 7 + col,
          });
        }
      }
    }
  }

  // ---- Lecterns down the middle, one scroll on each.
  SCROLLS.forEach((s, i) => {
    const x = 11 - i * 5;
    const z = i % 2 ? -2.2 : 2.2;
    b.add(new THREE.BoxGeometry(0.8, 0.9, 0.6), COLORS.maroon, { at: V(x, 0.45, z) });
    b.add(new THREE.BoxGeometry(1.4, 0.1, 0.8), COLORS.gold, { at: V(x, 0.95, z) });
    k.box(V(x, 0.5, z), V(1.4, 1, 0.8));
    const pt = pageTex(s.short);
    const page = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.42), new THREE.MeshStandardMaterial({ map: pt, roughness: 0.95, emissive: '#ffffff', emissiveMap: pt, emissiveIntensity: 0.25 }));
    page.rotation.x = -Math.PI / 2;
    page.rotation.z = z > 0 ? Math.PI : 0;
    page.position.set(x, 1.01, z);
    g.add(page);
    for (const e of [-1, 1]) b.add(new THREE.BoxGeometry(0.06, 0.06, 0.5), '#3a2418', { at: V(x + e * 0.66, 1.03, z) });
    k.target(s.key, V(x, 1.1, z - Math.sign(z) * 1.1), 2.2, `Scroll: ${s.panel.title}`, 'Read', () => ctx.openPanel(s.panel));
  });

  // ---- The scriptorium: four scribes at low desks; a page travels down the line.
  const sx = -L / 2 + 4;
  const scribes: Figure[] = [];
  const desks: THREE.Vector3[] = [];
  for (let i = 0; i < 4; i++) {
    const z = -4.5 + i * 3;
    // A writing desk in front, a cushioned bench behind (the seated pose sits behind its origin).
    const d = V(sx + 0.75, 0, z);
    desks.push(d);
    b.add(new THREE.BoxGeometry(0.6, 0.06, 1.3), COLORS.wood, { at: V(d.x, 0.66, d.z) });
    b.add(new THREE.BoxGeometry(0.5, 0.63, 1.1), COLORS.woodDark, { at: V(d.x, 0.315, d.z) });
    k.box(V(d.x, 0.35, d.z), V(0.6, 0.7, 1.3));
    const seatX = sx - 0.3 - SEAT_BACK * 0.92;
    b.add(new THREE.BoxGeometry(0.8, 0.36, 1.0), COLORS.maroon, { at: V(seatX, 0.18, z) });
    b.add(new THREE.BoxGeometry(0.82, 0.08, 1.02), COLORS.red, { at: V(seatX, 0.4, z) });
    const f = new Figure('monk');
    f.root.position.set(sx - 0.3, 0, z);
    f.root.rotation.y = Math.PI / 2;
    f.pose('Sitting_Idle_Loop', { fade: 0.01, speed: 0.8 + i * 0.1 });
    g.add(f.root);
    scribes.push(f);
    k.person(V(sx - 0.4, 0, z), 1.3, 0.45);
  }
  const stageCols = ['#efe2c0', '#e8d29a', '#d9e8c8', '#c8e0f0'];
  const pageMat = new THREE.MeshStandardMaterial({ color: stageCols[0], roughness: 0.9, side: THREE.DoubleSide });
  const moving = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.22), pageMat);
  moving.rotation.x = -Math.PI / 2;
  g.add(moving);
  const stamp = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ map: checkTex(), transparent: true, toneMapped: false }));
  stamp.rotation.x = -Math.PI / 2;
  stamp.visible = false;
  g.add(stamp);
  const st = stagesTex();
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.0), new THREE.MeshStandardMaterial({ map: st, roughness: 0.9, emissive: '#ffffff', emissiveMap: st, emissiveIntensity: 0.25 }));
  plaque.position.set(-L / 2 + 0.12, 3.2, 0);
  plaque.rotation.y = Math.PI / 2;
  g.add(plaque);
  k.target('scriptorium', V(sx + 3, 1.1, 0), 3.2, 'The scribes', 'About', () => ctx.openPanel(LIBRARY.scriptorium));

  const mesh = b.build();
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  g.add(mesh);

  let t = 0;
  return {
    scene: k.scene,
    spawn: k.w(V(L / 2 - 2.5, 0, 0)),
    facing: -Math.PI / 2,
    exit: k.w(V(L / 2 - 1.2, 1.1, 0)),
    targets: k.targets,
    onEnter(first) {
      ctx.discover('libhall');
      if (first) ctx.openPanel(LIBRARY.enter);
    },
    update(dt, now, _p, reduced) {
      k.update(now, reduced);
      for (const f of scribes) f.animate(dt, 0, reduced);
      // Each scribe works on the page a while, then hands it on; the last one checks it.
      t += dt * (reduced ? 0.5 : 1);
      const cycle = 4 * 3.2;
      const u = (t % cycle) / 3.2;
      const stage = Math.floor(u);
      const f = u - stage;
      const a = desks[stage];
      const next = desks[Math.min(3, stage + 1)];
      const pass = stage < 3 && f > 0.75 ? (f - 0.75) / 0.25 : 0;
      moving.position.lerpVectors(a, next, pass).setY(0.7 + Math.sin(pass * Math.PI) * 0.3);
      moving.rotation.z = Math.sin(t * 3) * 0.02 * (1 - pass);
      pageMat.color.set(stageCols[stage]);
      stamp.visible = stage === 3 && f > 0.4;
      stamp.position.copy(desks[3]).setY(0.71);
    },
  };
}

function pageTex(title: string) {
  return canvasTex(512, 172, (c) => {
    c.fillStyle = '#efe2c0';
    c.fillRect(0, 0, 512, 172);
    c.strokeStyle = '#8e3328';
    c.lineWidth = 4;
    c.strokeRect(10, 10, 492, 152);
    c.strokeRect(22, 22, 70, 128);
    c.strokeRect(420, 22, 70, 128);
    c.fillStyle = '#3a2216';
    c.textAlign = 'center';
    c.font = '600 40px Georgia, serif';
    c.fillText(title, 256, 100);
  });
}

function checkTex() {
  return canvasTex(128, 128, (c) => {
    c.strokeStyle = '#2f9a5a';
    c.lineWidth = 14;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(28, 68);
    c.lineTo(54, 94);
    c.lineTo(100, 34);
    c.stroke();
  });
}

function stagesTex() {
  return canvasTex(840, 200, (c) => {
    c.fillStyle = '#7a2a22';
    c.fillRect(0, 0, 840, 200);
    c.fillStyle = '#efe2c0';
    c.fillRect(10, 10, 820, 180);
    c.fillStyle = '#3a2216';
    c.textAlign = 'center';
    c.font = '600 34px Georgia, serif';
    ['specification', 'requirements', 'tests', 'checked'].forEach((s, i) => {
      c.fillText(s, 105 + i * 210, 115);
      if (i < 3) c.fillText('→', 210 + i * 210, 115);
    });
  });
}
