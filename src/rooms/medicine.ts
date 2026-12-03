import * as THREE from 'three';
import { MEDHALL, PROJECTS, TEMPLE } from '../content';
import { Figure } from '../characters';
import { Batch, COLORS } from '../lowpoly';
import type { Physics } from '../physics';
import { artUrl, board, painting } from '../world/signs';
import { RoomKit, V, canvasTex, type Room, type RoomCtx } from './kit';

const L = 40;
const W = 20;
const H = 9;

/**
 * The medicine hall: one walk from the door to the far end, premed to surgery.
 * Premed and shadowing by the door, the two research alcoves either side in the middle, the
 * Anatomy Type screen, an amchi (Tibetan doctor) preparing medicines under the medical tree,
 * and the operating table at the end of the path.
 */
export function buildMedicine(origin: THREE.Vector3, physics: Physics, ctx: RoomCtx): Room {
  const k = new RoomKit(origin, physics, ctx, '#20283a', '#4c5a72', 0.012);
  const g = k.group;
  k.shell(L, W, H, { wall: '#e8e0d0', floor: '#9a9488' });
  k.pillars([-12, -4, 4, 12], [-4.2, 4.2], H);
  k.scene.add(new THREE.HemisphereLight('#dfe6f2', '#5a4a3e', 1.5));
  k.shafts([[-8, -2], [6, 2]], H, 1);
  for (const x of [-14, -2, 10]) k.light('#ffe2bc', 50, V(x, 6, 0), 24, 1.6);

  const b = new Batch();
  // The path: a blue runner from door to table.
  b.add(new THREE.BoxGeometry(L - 6, 0.04, 2.2), '#2d4f86', { at: V(1, 0.02, 0) });
  for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(L - 6, 0.05, 0.16), COLORS.gold, { at: V(1, 0.03, s * 1.2) });
  const sign = (text: string, sub: string, at: THREE.Vector3, rotY: number) => {
    const s = board(1.6, 0.8, (c, w, h) => {
      c.fillStyle = '#4a2a1e';
      c.textAlign = 'center';
      c.font = '600 54px Georgia, serif';
      c.fillText(text, w / 2, h * 0.5);
      c.font = 'italic 30px Georgia, serif';
      c.fillText(sub, w / 2, h * 0.78);
    });
    s.position.copy(at);
    s.rotation.y = rotY;
    g.add(s);
    b.add(new THREE.BoxGeometry(0.1, at.y - 0.4, 0.1), COLORS.woodDark, { at: V(at.x, (at.y - 0.4) / 2, at.z - Math.cos(rotY) * 0.05) });
  };

  // ---- 1. Premed (by the door, left): a study desk with books, a lamp, a Columbia-blue banner.
  const desk = V(14, 0, 6.5);
  b.add(new THREE.BoxGeometry(2.4, 0.08, 1.1), COLORS.wood, { at: V(desk.x, 0.78, desk.z) });
  for (const [dx, dz] of [[-1.1, -0.45], [1.1, -0.45], [-1.1, 0.45], [1.1, 0.45]]) b.add(new THREE.BoxGeometry(0.08, 0.78, 0.08), COLORS.woodDark, { at: V(desk.x + dx, 0.39, desk.z + dz) });
  ['#1d4e89', '#c0392b', '#2f7d4b', '#d4a23a', '#6f4a8a'].forEach((c, i) => b.add(new THREE.BoxGeometry(0.24, 0.32 - i * 0.03, 0.06), c, { at: V(desk.x - 0.9 + i * 0.08, 0.98, desk.z + 0.2), seed: i }));
  b.add(new THREE.BoxGeometry(0.42, 0.03, 0.3), '#f2ede4', { at: V(desk.x + 0.2, 0.84, desk.z) });
  b.add(new THREE.BoxGeometry(0.16, 0.03, 0.12), '#2a2a2a', { at: V(desk.x + 0.8, 0.84, desk.z - 0.1) });
  k.box(V(desk.x, 0.45, desk.z), V(2.4, 0.9, 1.1));
  const banner = canvasTex(256, 640, (c) => {
    c.fillStyle = '#9bc4e2';
    c.fillRect(0, 0, 256, 640);
    c.fillStyle = '#1d3d6b';
    c.textAlign = 'center';
    c.font = '600 44px Georgia, serif';
    c.fillText('Columbia', 128, 200);
    c.font = '34px Georgia, serif';
    c.fillText("College '28", 128, 260);
    c.font = 'italic 30px Georgia, serif';
    c.fillText('premed', 128, 420);
  });
  const bn = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 3), new THREE.MeshStandardMaterial({ map: banner, side: THREE.DoubleSide, roughness: 0.9 }));
  bn.position.set(desk.x, 3.2, W / 2 - 0.12);
  bn.rotation.y = Math.PI;
  g.add(bn);
  sign('Premed', 'station one', V(15.8, 1.2, 2.3), Math.PI / 2);
  k.target('premed', V(desk.x, 1.1, desk.z - 1.4), 3, 'Premed at Columbia', 'About', () => ctx.openPanel(MEDHALL.premed));

  // ---- 2. Shadowing (by the door, right): a clinic bay with a bed, curtain and monitor.
  const bay = V(14, 0, -6.5);
  b.add(new THREE.BoxGeometry(2.2, 0.55, 1.0), '#c9ced6', { at: V(bay.x, 0.45, bay.z) });
  b.add(new THREE.BoxGeometry(2.0, 0.14, 0.9), '#f4f6f8', { at: V(bay.x, 0.8, bay.z) });
  b.add(new THREE.BoxGeometry(0.5, 0.12, 0.6), '#ffffff', { at: V(bay.x - 0.75, 0.92, bay.z) });
  b.add(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 6), '#9aa0aa', { at: V(bay.x - 1.4, 0.95, bay.z + 0.6) });
  b.add(new THREE.BoxGeometry(0.16, 0.24, 0.06), '#d6e6f2', { at: V(bay.x - 1.4, 1.8, bay.z + 0.6) });
  b.add(new THREE.BoxGeometry(0.5, 0.36, 0.08), '#1f2630', { at: V(bay.x + 1.4, 1.5, bay.z - 0.5) });
  b.add(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 6), '#9aa0aa', { at: V(bay.x + 1.4, 0.65, bay.z - 0.5) });
  for (let i = 0; i < 8; i++) b.add(new THREE.BoxGeometry(0.34, 2.1, 0.05), i % 2 ? '#a9cfc6' : '#9cc4bb', { at: V(bay.x - 1.3 + i * 0.34, 1.25, bay.z - 1.0 - (i % 2) * 0.06), rotY: 0.1 });
  const trace = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.26), new THREE.MeshBasicMaterial({ map: ecgTex(), toneMapped: false }));
  trace.position.set(bay.x + 1.4, 1.5, bay.z - 0.45);
  g.add(trace);
  k.box(V(bay.x, 0.5, bay.z), V(2.2, 1, 1));
  sign('Shadowing', 'station two', V(15.8, 1.2, -2.3), Math.PI / 2);
  k.target('shadowing', V(bay.x, 1.1, bay.z + 1.5), 3, 'Clinical shadowing', 'About', () => ctx.openPanel(MEDHALL.shadowing));

  // ---- 3. Research alcoves: MSK (left), Tishkoff Lab (right).
  const msk = V(0, 0, 7.6);
  b.add(new THREE.BoxGeometry(3.2, 0.08, 1.2), '#cfd4da', { at: V(msk.x, 0.85, msk.z) });
  b.add(new THREE.BoxGeometry(3.0, 0.82, 1.0), '#8a909a', { at: V(msk.x, 0.41, msk.z) });
  for (const dx of [-0.8, 0.8]) b.add(new THREE.BoxGeometry(1.0, 0.62, 0.06), '#1f2630', { at: V(msk.x + dx, 1.25, msk.z + 0.35) });
  k.box(V(msk.x, 0.45, msk.z), V(3.2, 0.9, 1.2));
  for (const [dx, plot] of [[-0.8, 0], [0.8, 1]] as const) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.54), new THREE.MeshBasicMaterial({ map: plotTex(plot), toneMapped: false }));
    s.position.set(msk.x + dx, 1.25, msk.z + 0.32);
    s.rotation.y = Math.PI;
    g.add(s);
  }
  sign('MSK', 'global oncology', V(msk.x - 2.4, 1.2, msk.z - 1.0), Math.PI);
  k.target('msk', V(msk.x, 1.1, msk.z - 1.6), 3, 'Memorial Sloan Kettering', 'About', () => ctx.openPanel(MEDHALL.msk));

  const tk = V(0, 0, -7.6);
  b.add(new THREE.BoxGeometry(3.2, 0.08, 1.2), '#e2ddd2', { at: V(tk.x, 0.85, tk.z) });
  b.add(new THREE.BoxGeometry(3.0, 0.82, 1.0), '#6a5a48', { at: V(tk.x, 0.41, tk.z) });
  for (let i = 0; i < 6; i++) b.add(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 6), ['#d6402f', '#3a7bd5', '#f2c230'][i % 3], { at: V(tk.x - 1.2 + i * 0.12, 1.0, tk.z - 0.2) });
  b.add(new THREE.BoxGeometry(0.8, 0.04, 0.3), '#cfd4da', { at: V(tk.x - 0.9, 0.9, tk.z - 0.2) });
  b.add(new THREE.CylinderGeometry(0.12, 0.16, 0.12, 8), '#2a2a2a', { at: V(tk.x + 0.7, 0.95, tk.z) }); // microscope
  b.add(new THREE.BoxGeometry(0.08, 0.42, 0.1), '#2a2a2a', { at: V(tk.x + 0.78, 1.2, tk.z) });
  b.add(new THREE.CylinderGeometry(0.04, 0.05, 0.28, 6), '#d8d8d8', { at: V(tk.x + 0.66, 1.3, tk.z) });
  k.box(V(tk.x, 0.45, tk.z), V(3.2, 0.9, 1.2));
  // A painted view of the high plateau over the bench: the question the lab studies.
  const pt = plateauTex();
  const peaks = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.2), new THREE.MeshStandardMaterial({ map: pt, roughness: 0.95, emissive: '#ffffff', emissiveMap: pt, emissiveIntensity: 0.2 }));
  peaks.position.set(tk.x, 3.0, -W / 2 + 0.1);
  g.add(peaks);
  sign('Tishkoff Lab', 'high altitude', V(tk.x + 2.4, 1.2, tk.z + 1.0), 0);
  k.target('tishkoff', V(tk.x, 1.1, tk.z + 1.6), 3, 'Tishkoff Lab', 'About', () => ctx.openPanel(MEDHALL.tishkoff));

  // ---- 4. Anatomy Type: a screen that plays the game.
  const scr = V(-8, 0, 6.6);
  b.add(new THREE.BoxGeometry(2.6, 1.6, 0.14), '#1a1d24', { at: V(scr.x, 1.9, scr.z) });
  b.add(new THREE.BoxGeometry(0.2, 1.1, 0.2), '#1a1d24', { at: V(scr.x, 0.55, scr.z) });
  b.add(new THREE.BoxGeometry(1.0, 0.06, 0.6), '#1a1d24', { at: V(scr.x, 0.03, scr.z) });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.4), new THREE.MeshBasicMaterial({ map: anatomyTex(), toneMapped: false }));
  face.position.set(scr.x, 1.9, scr.z - 0.08);
  face.rotation.y = Math.PI;
  g.add(face);
  k.box(V(scr.x, 1, scr.z), V(2.6, 2, 0.6));
  k.target(null, V(scr.x, 1.1, scr.z - 1.5), 2.6, 'Play Anatomy Type', 'Play', () => ctx.openPanel(PROJECTS[0], { playEmbed: true }));

  // ---- 5. The amchi under the medical tree: Sowa Rigpa, the medicine of Tibet.
  const am = V(-8, 0, -6.4);
  const tree = painting(artUrl('blue-beryl-tree') ?? artUrl('medical-tree'), 2.4, 3.4);
  tree.position.set(am.x, 3.6, -W / 2 + 0.1);
  g.add(tree);
  b.add(new THREE.BoxGeometry(1.4, 0.2, 1.0), COLORS.maroon, { at: V(am.x, 0.1, am.z - 0.6) });
  b.add(new THREE.BoxGeometry(1.2, 0.4, 0.6), COLORS.woodDark, { at: V(am.x, 0.2, am.z + 0.4) });
  b.add(new THREE.CylinderGeometry(0.14, 0.1, 0.12, 8), '#6a6a6a', { at: V(am.x, 0.46, am.z + 0.4) }); // mortar
  for (let i = 0; i < 6; i++) b.add(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 6), ['#c9a34a', '#7a8a3a', '#8a3a2a'][i % 3], { at: V(am.x - 0.45 + (i % 3) * 0.12, 0.48, am.z + 0.25 + Math.floor(i / 3) * 0.3) });
  for (let j = 0; j < 12; j++) b.add(new THREE.CylinderGeometry(0.14, 0.14, 0.32, 6), ['#d4a23a', '#3c9a5f', '#c0392b', '#f2ede4'][j % 4], { at: V(am.x - 3.2 + (j % 6) * 0.3, 0.7 + Math.floor(j / 6) * 0.9, -W / 2 + 0.7) });
  b.add(new THREE.BoxGeometry(2.0, 2.2, 0.6), '#3a2418', { at: V(am.x - 2.45, 1.1, -W / 2 + 0.4) });
  k.box(V(am.x - 2.45, 1.1, -W / 2 + 0.4), V(2.0, 2.2, 0.6));
  k.box(V(am.x, 0.2, am.z + 0.4), V(1.2, 0.4, 0.6));
  const amchi = new Figure('monk');
  amchi.root.position.set(am.x, 0.2, am.z - 0.6 - 0.25);
  amchi.root.rotation.y = 0;
  amchi.pose('Sitting_Idle_Loop', { fade: 0.01 });
  g.add(amchi.root);
  k.person(V(am.x, 0, am.z - 0.6), 1.2, 0.4);
  k.target('blueBeryl', V(am.x, 1.1, am.z - 2.0), 3, 'The amchi and the medical tree', 'About', () =>
    ctx.openPanel({
      ...TEMPLE.blueBeryl,
      kicker: 'Sowa Rigpa · Tibetan medicine',
      body: [
        'An amchi, a doctor of Tibetan medicine, grinds herbs for medicine beneath a painting of the medical tree, which teaches the roots, trunks and leaves of health and disease.',
        ...TEMPLE.blueBeryl.body,
      ],
    }),
  );

  // ---- 6. Surgery, where the path leads: a table under the operating lamp.
  const or = V(-16.5, 0, 0);
  b.add(new THREE.BoxGeometry(2.6, 0.12, 0.9), '#5f8f9a', { at: V(or.x, 0.95, or.z) });
  b.add(new THREE.BoxGeometry(0.4, 0.9, 0.4), '#9aa0aa', { at: V(or.x, 0.45, or.z) });
  b.add(new THREE.BoxGeometry(1.2, 0.04, 0.5), '#d8dde2', { at: V(or.x + 1.6, 1.0, or.z - 1.1) }); // instrument tray
  b.add(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 6), '#9aa0aa', { at: V(or.x + 1.6, 0.5, or.z - 1.1) });
  b.add(new THREE.CylinderGeometry(0.06, 0.06, H - 4, 6), '#9aa0aa', { at: V(or.x, 4 + (H - 4) / 2, or.z) });
  b.add(new THREE.CylinderGeometry(0.75, 0.9, 0.3, 16), '#d8dde2', { at: V(or.x, 3.9, or.z) });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3, 2.8), toneMapped: false }));
  disc.position.set(or.x, 3.74, or.z);
  disc.rotation.x = Math.PI / 2;
  g.add(disc);
  const spot = new THREE.SpotLight('#fff6e8', 600, 10, 0.45, 0.5, 1.2);
  spot.position.set(or.x, 3.7, or.z);
  spot.target.position.set(or.x, 0, or.z);
  spot.castShadow = true;
  g.add(spot, spot.target);
  k.box(V(or.x, 0.5, or.z), V(2.6, 1, 0.9), { noStand: true });
  sign('Surgery', 'where the path leads', V(or.x + 3.2, 1.2, 2.2), Math.PI / 2);
  k.target('surgery', V(or.x + 2.4, 1.1, or.z), 3.2, 'Surgery', 'About', () => ctx.openPanel(MEDHALL.surgery));

  const mesh = b.build();
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  g.add(mesh);

  return {
    scene: k.scene,
    spawn: k.w(V(L / 2 - 2.5, 0, 0)),
    facing: -Math.PI / 2,
    exit: k.w(V(L / 2 - 1.2, 1.1, 0)),
    targets: k.targets,
    onEnter(first) {
      ctx.discover('medhall');
      if (first) ctx.openPanel(MEDHALL.enter);
    },
    update(dt, now, _p, reduced) {
      k.update(now, reduced);
      amchi.animate(dt, 0, reduced);
      (trace.material.map as THREE.Texture).offset.x = (now * 0.35) % 1;
    },
  };
}

/** A heartbeat trace that scrolls across the monitor. */
function ecgTex() {
  const t = canvasTex(256, 128, (c) => {
    c.fillStyle = '#0d1a14';
    c.fillRect(0, 0, 256, 128);
    c.strokeStyle = '#5cff9a';
    c.lineWidth = 3;
    c.beginPath();
    for (let x = 0; x <= 256; x++) {
      const p = x % 128;
      const y = p > 50 && p < 56 ? 64 - (p - 50) * 9 : p >= 56 && p < 62 ? 10 + (p - 56) * 14 : p >= 62 && p < 66 ? 94 - (p - 62) * 7 : 64;
      if (x === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Abstract charts (no real data): a feature-importance bar chart and a scatter of points. */
function plotTex(kind: 0 | 1) {
  return canvasTex(320, 188, (c) => {
    c.fillStyle = '#0f1724';
    c.fillRect(0, 0, 320, 188);
    c.fillStyle = '#9fb3cc';
    c.font = '14px system-ui, sans-serif';
    c.fillText(kind ? 'model explanation' : 'cohort overview', 14, 22);
    if (kind) {
      [150, 118, 92, 70, 52, 38].forEach((w, i) => {
        c.fillStyle = i % 2 ? '#3a7bd5' : '#e8442e';
        c.fillRect(110, 38 + i * 23, w, 14);
        c.fillStyle = '#56657a';
        c.fillRect(20, 40 + i * 23, 74, 10);
      });
    } else {
      let s = 7;
      const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 90; i++) {
        c.fillStyle = r() > 0.5 ? '#5cc8ff' : '#f2c230';
        c.beginPath();
        c.arc(24 + r() * 280, 40 + r() * 135, 3, 0, Math.PI * 2);
        c.fill();
      }
    }
  });
}

function plateauTex() {
  return canvasTex(880, 440, (c) => {
    const sky = c.createLinearGradient(0, 0, 0, 440);
    sky.addColorStop(0, '#4f5bb4');
    sky.addColorStop(1, '#f2dce6');
    c.fillStyle = sky;
    c.fillRect(0, 0, 880, 440);
    const ridge = (y: number, amp: number, col: string, snow: boolean) => {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(0, 440);
      const pts: [number, number][] = [];
      for (let x = 0; x <= 880; x += 40) pts.push([x, y - Math.abs(Math.sin(x * 0.011 + y) * amp) - (x % 120 === 0 ? amp * 0.4 : 0)]);
      pts.forEach(([x, yy]) => c.lineTo(x, yy));
      c.lineTo(880, 440);
      c.fill();
      if (snow) {
        c.fillStyle = '#eef0fb';
        for (const [x, yy] of pts) if (yy < y - amp * 0.7) c.fillRect(x - 10, yy, 20, 12);
      }
    };
    ridge(300, 150, '#5e69ae', true);
    ridge(360, 70, '#535ea4', false);
    c.fillStyle = '#c2b487';
    c.fillRect(0, 400, 880, 40);
  });
}

function anatomyTex() {
  return canvasTex(512, 300, (c) => {
    const bg = c.createLinearGradient(0, 0, 0, 300);
    bg.addColorStop(0, '#16233a');
    bg.addColorStop(1, '#0b1220');
    c.fillStyle = bg;
    c.fillRect(0, 0, 512, 300);
    c.fillStyle = '#f2ede4';
    c.font = '600 40px Georgia, serif';
    c.textAlign = 'center';
    c.fillText('Anatomy Type', 256, 70);
    // A simple skull outline.
    c.strokeStyle = '#e9dcc0';
    c.lineWidth = 5;
    c.beginPath();
    c.ellipse(256, 160, 52, 58, 0, Math.PI * 0.85, Math.PI * 2.15);
    c.stroke();
    c.strokeRect(226, 200, 60, 30);
    c.fillStyle = '#e9dcc0';
    for (const x of [234, 278]) {
      c.beginPath();
      c.arc(x, 162, 12, 0, Math.PI * 2);
      c.fill();
    }
    c.font = '22px ui-monospace, monospace';
    c.fillStyle = '#8fd0ff';
    c.fillText('> mandi_ble', 256, 272);
  });
}
