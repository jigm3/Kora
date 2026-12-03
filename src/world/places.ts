import * as THREE from 'three';
import { CHAPTERS, GREETING, PLACES, SACRED, TIMELINE } from '../content';
import type { PlaceCtx, Target } from '../interactions';
import { KORA_INNER, deg, onKora } from '../layout';
import { Batch, COLORS, FLAT, FLAT_GOLD, paint } from '../lowpoly';
import type { Physics } from '../physics';
import type { Courtyards } from './courtyards';
import type { PrayerWheel } from './prayerWheels';

/**
 * Public-domain paintings, if they have been added to src/art/ (see CREDITS.md). Picked up at
 * build time, so a missing painting never causes a failed request: it stays behind its curtain.
 */
const ART = import.meta.glob('../art/*.{jpg,jpeg,png,webp}', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const artUrl = (name: string) => Object.entries(ART).find(([k]) => k.includes(name))?.[1];

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const ROMAN = ['I', 'II'];
/** Gallery wheels that reveal each timeline board's entries. */
const BOARDS = [
  { angle: deg(48.4), entries: [0, 1, 2, 3, 4] },
  { angle: deg(73.6), entries: [5, 6, 7, 8] },
];
/** Chapel wheel angles in CHAPTERS order (clockwise from the east gate). */
const CHAPELS = [deg(118), deg(203), deg(252), deg(340)];

export interface Places {
  targets: Target[];
  /** Keys for the mala, registered up front. */
  keys: string[];
  /** The visitor turned this wheel. */
  spun(w: PrayerWheel): void;
  update(dt: number): void;
}

/**
 * The places where Jigme's story is told outdoors: the elder and the Wheel of Life at the
 * east gate, timeline boards beside the wheel galleries, chapter plaques at the four chapel
 * wheels, the classroom and debate courtyard, the bell by the stupa (contact), and the doors
 * of the medicine hall and library.
 */
export function buildPlaces(scene: THREE.Scene, physics: Physics, yards: Courtyards, wheels: PrayerWheel[], ctx: PlaceCtx): Places {
  const targets: Target[] = [];
  const keys: string[] = [];
  const b = new Batch();
  const place = (key: string, pos: THREE.Vector3, range: number, label: string, button: string, act: () => void, info?: Target['info']) => {
    keys.push(key);
    targets.push({ kind: 'place', pos, range, label: () => label, button: () => button, info, act: () => (ctx.discover(key), act()) });
  };

  // ---- East gate: the elder's greeting, the Wheel of Life, and the way to the simple site.
  place('greeter', yards.greeter.pos.clone().setY(1.1), 2.6, 'Talk to the elder', 'Talk', () => ctx.openPanel(GREETING));
  const gateFace = 71.48; // inner face of the east gate tower
  const mural = painting(artUrl('wheel-of-life'), 2.2, 2.9);
  mural.position.set(gateFace - 0.02, 2.65, -3.65);
  mural.rotation.y = -Math.PI / 2;
  scene.add(mural);
  place('mural', V(gateFace - 1.2, 1.1, -3.65), 2.8, 'The Wheel of Life', 'About', () => ctx.openPanel(SACRED.wheelOfLife));
  const sign = board(1.5, 0.95, (g, w, h) => {
    g.fillStyle = '#3a2216';
    g.font = `600 ${h * 0.17}px Georgia, serif`;
    g.textAlign = 'center';
    g.fillText('Prefer reading?', w / 2, h * 0.36);
    g.font = `${h * 0.13}px system-ui, sans-serif`;
    g.fillText('The simple site →', w / 2, h * 0.62);
    g.font = `${h * 0.09}px system-ui, sans-serif`;
    g.fillStyle = '#7a2a22';
    g.fillText('everything here, on one plain page', w / 2, h * 0.82);
  });
  sign.position.set(gateFace - 0.04, 1.75, 3.65);
  sign.rotation.y = -Math.PI / 2;
  scene.add(sign);
  targets.push({
    kind: 'place',
    pos: V(gateFace - 1.2, 1.1, 3.65),
    range: 2.4,
    label: () => 'Go to the simple site',
    button: () => 'Open',
    act: () => ctx.openPanel(PLACES.skip),
  });

  // ---- Timeline boards beside the galleries, revealed as the visitor spins gallery wheels.
  let revealed = 0;
  const boards = BOARDS.map((def, bi) => {
    const p = onKora(def.angle, KORA_INNER - 0.35);
    const facing = Math.atan2(p.x, p.z); // outward, toward the kora
    const post = (side: number) => {
      const off = V(Math.cos(def.angle + Math.PI / 2), 0, Math.sin(def.angle + Math.PI / 2)).multiplyScalar(side * 0.68);
      b.add(new THREE.BoxGeometry(0.12, 2.4, 0.12), COLORS.woodDark, { at: p.clone().add(off).setY(1.2) });
    };
    post(-1);
    post(1);
    b.add(new THREE.BoxGeometry(1.62, 0.16, 0.3), COLORS.maroon, { at: p.clone().setY(2.42), rotY: facing });
    physics.box(p.clone().setY(1.2), V(1.5, 2.4, 0.2), facing);
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 860;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.28, roughness: 0.9 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.75), mat);
    mesh.position.copy(p).setY(1.45).addScaledVector(V(Math.cos(def.angle), 0, Math.sin(def.angle)), 0.07);
    mesh.rotation.y = facing;
    scene.add(mesh);
    const draw = () => drawTimeline(canvas, ROMAN[bi], def.entries, revealed, tex);
    draw();
    targets.push({
      kind: 'place',
      pos: mesh.position.clone().setY(1.1),
      range: 2.4,
      label: () => 'Read the timeline',
      button: () => 'Read',
      act: () => {
        const shown = def.entries.filter((i) => i < revealed);
        ctx.openPanel({
          kicker: `The path so far · ${ROMAN[bi]}`,
          title: shown.length ? 'Timeline' : 'Spin the wheels',
          body: shown.length
            ? shown.map((i) => `${TIMELINE[i].when}: ${TIMELINE[i].title}. ${TIMELINE[i].body}`)
            : ['Each prayer wheel you turn in the galleries reveals the next moment on this board, in order.'],
        });
      },
    });
    return draw;
  });
  TIMELINE.forEach((_, i) => keys.push('time' + i));
  const spunGallery = new Set<PrayerWheel>();
  const spunChapel = new Set<PrayerWheel>();

  // ---- Chapter plaques at the chapel wheels.
  const chapelWheels = CHAPELS.map((a) => {
    let best = wheels[0];
    for (const w of wheels) if (!w.byPassers && Math.abs(angleDiff(w.koraAngle, a)) < Math.abs(angleDiff(best.koraAngle, a))) best = w;
    return best;
  });
  CHAPTERS.forEach((ch, i) => {
    const a = CHAPELS[i] - deg(3.1);
    const p = onKora(a, KORA_INNER - 0.25);
    const facing = Math.atan2(p.x, p.z);
    b.add(new THREE.BoxGeometry(0.1, 1.2, 0.1), COLORS.woodDark, { at: p.clone().setY(0.6) });
    const plaque = board(0.9, 0.6, (g, w, h) => {
      g.fillStyle = '#7a2a22';
      g.font = `${h * 0.13}px Georgia, serif`;
      g.textAlign = 'center';
      g.fillText(ch.kicker!, w / 2, h * 0.34);
      g.fillStyle = '#2b1a12';
      g.font = `600 ${h * 0.26}px Georgia, serif`;
      g.fillText(ch.title, w / 2, h * 0.68);
    });
    plaque.position.copy(p).setY(1.3).addScaledVector(V(Math.cos(a), 0, Math.sin(a)), 0.07);
    plaque.rotation.y = facing;
    scene.add(plaque);
    place('chapter' + i, p.clone().setY(1.1), 2.2, `Chapter: ${ch.title}`, 'Read', () => ctx.openPanel(ch));
  });

  // ---- Courtyards.
  place('classroom', yards.classroom.center.clone().setY(1.1), 6, 'The classroom', 'About', () => ctx.openPanel(PLACES.classroom));
  place('debate', yards.debate.center.clone().setY(1.1), 6.5, 'The debate courtyard', 'About', () => ctx.openPanel(PLACES.debate));

  // ---- The bell by the north-east stupa: ring it to get in touch.
  const bellAt = V(27.5, 0, -18.6);
  for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.18, 2.9, 0.18), COLORS.maroon, { at: bellAt.clone().add(V(s * 0.9, 1.45, 0)) });
  b.add(new THREE.BoxGeometry(2.3, 0.2, 0.3), COLORS.woodDark, { at: bellAt.clone().setY(2.95) });
  b.add(new THREE.BoxGeometry(2.6, 0.12, 0.6), COLORS.maroon, { at: bellAt.clone().setY(3.1) });
  b.add(new THREE.BoxGeometry(2.6, 0.25, 1.2), COLORS.stone, { at: bellAt.clone().setY(0.12), vary: 0.06 });
  physics.box(bellAt.clone().setY(0.12), V(2.6, 0.25, 1.2));
  for (const s of [-1, 1]) physics.box(bellAt.clone().add(V(s * 0.9, 1.45, 0)), V(0.2, 2.9, 0.2));
  const bell = new THREE.Group();
  bell.position.copy(bellAt).setY(2.85);
  const bellPts = [
    [0, 0], [0.1, 0], [0.12, -0.05], [0.2, -0.12], [0.24, -0.35], [0.28, -0.6], [0.36, -0.72], [0.37, -0.78], [0, -0.78],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const bellMesh = new THREE.Mesh(paint(new THREE.LatheGeometry(bellPts, 10), COLORS.gold, 0.06), FLAT_GOLD);
  bellMesh.castShadow = true;
  const striker = new THREE.Mesh(paint(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 5), COLORS.woodDark), FLAT);
  striker.position.set(0, -0.92, 0);
  bell.add(bellMesh, striker);
  scene.add(bell);
  let swing = 0;
  let swingV = 0;
  place('bell', bellAt.clone().setY(1.1).add(V(0, 0, 0.9)), 2.4, 'Ring the bell', 'Ring', () => {
    ctx.sound.bigBell(bell.position.clone().setY(2.4));
    swingV += 2.2;
    window.setTimeout(() => ctx.openPanel(PLACES.contact), 700);
  });

  // ---- Medicine hall (north) and library (west): their doors, until the halls open inside.
  place('medicine', onKora(deg(-90), 62.3, 1.1), 3, 'The medicine hall', 'About', () => ctx.openPanel(PLACES.medicine));
  place('library', onKora(deg(180), 62.3, 1.1), 3, 'The library', 'About', () => ctx.openPanel(PLACES.library));

  scene.add(b.build());

  return {
    targets,
    keys,
    spun(w) {
      if (w.byPassers) {
        if (spunGallery.has(w) || revealed >= TIMELINE.length) return;
        spunGallery.add(w);
        revealed = Math.min(TIMELINE.length, spunGallery.size);
        const e = TIMELINE[revealed - 1];
        ctx.discover('time' + (revealed - 1));
        ctx.toast(`Timeline · ${e.when}: ${e.short}`, 3200);
        boards.forEach((draw) => draw());
        if (revealed === TIMELINE.length) window.setTimeout(() => ctx.toast('The whole timeline is revealed. Read it on the boards beside the galleries.', 4500), 3400);
      } else if (!spunChapel.has(w)) {
        spunChapel.add(w);
        const i = chapelWheels.indexOf(w);
        if (i >= 0) ctx.toast(`${CHAPTERS[i].kicker}: ${CHAPTERS[i].title}. Read the plaque beside the wheel.`, 3800);
      }
    },
    update(dt) {
      // A damped swing after the bell is rung.
      swingV += (-swing * 18 - swingV * 1.4) * dt;
      swing += swingV * dt;
      bell.rotation.x = swing * 0.25;
      striker.rotation.x = -swing * 0.4;
    },
  };
}

function angleDiff(a: number, b: number) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

/** A painted wooden signboard (front faces +Z), drawn with `paint` on parchment. */
function board(w: number, h: number, paintFn: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const g = c.getContext('2d')!;
  g.fillStyle = '#7a2a22';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#efe2c0';
  g.fillRect(14, 14, c.width - 28, c.height - 28);
  paintFn(g, c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const group = new THREE.Group();
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.25, roughness: 0.9 }),
  );
  face.position.z = 0.035;
  const back = new THREE.Mesh(paint(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.06), COLORS.woodDark), FLAT);
  back.castShadow = true;
  group.add(back, face);
  return group;
}

/**
 * A framed painting (front faces +Z). Without the image file, a yellow silk curtain hangs
 * over it, the way thangkas are often kept covered.
 */
function painting(url: string | undefined, w: number, h: number) {
  const g = new THREE.Group();
  const frame = new Batch();
  frame.add(new THREE.BoxGeometry(w + 0.3, h + 0.3, 0.08), COLORS.maroon, { vary: 0.04 });
  frame.add(new THREE.BoxGeometry(w + 0.5, 0.16, 0.16), COLORS.woodDark, { at: V(0, h / 2 + 0.25, 0.04) });
  g.add(frame.build());
  if (url) {
    const tex = new THREE.TextureLoader().load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    const art = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.2 }));
    art.position.z = 0.05;
    g.add(art);
  } else {
    // Gathered silk: a pleated surface in saffron with a red border.
    const silk = new THREE.PlaneGeometry(w, h + 0.1, 12, 1);
    const p = silk.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(Math.sin(p.getX(i) * 9)) * 0.06);
    const cloth = new Batch();
    cloth.add(silk, (c) => (Math.abs(c.x) > w / 2 - 0.12 ? COLORS.red : '#e0ad2a'), { vary: 0.08, at: V(0, -0.05, 0.06) });
    cloth.add(new THREE.BoxGeometry(w * 0.4, 0.5, 0.05), COLORS.blue, { at: V(0, h / 2 - 0.25, 0.12) });
    g.add(cloth.build());
  }
  g.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.castShadow = true) : null));
  return g;
}

function drawTimeline(c: HTMLCanvasElement, part: string, entries: number[], revealed: number, tex: THREE.CanvasTexture) {
  const g = c.getContext('2d')!;
  const W = c.width;
  const H = c.height;
  g.fillStyle = '#7a2a22';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#efe2c0';
  g.fillRect(18, 18, W - 36, H - 36);
  g.fillStyle = '#d4a23a';
  g.fillRect(18, 118, W - 36, 6);
  g.textAlign = 'center';
  g.fillStyle = '#2b1a12';
  g.font = '600 46px Georgia, serif';
  g.fillText(`The path so far · ${part}`, W / 2, 88);
  const rowH = (H - 170) / entries.length;
  entries.forEach((i, k) => {
    const y = 160 + k * rowH;
    const shown = i < revealed;
    const e = TIMELINE[i];
    g.textAlign = 'left';
    // A lamp-like dot: lit gold or unlit.
    g.beginPath();
    g.arc(58, y + 34, 14, 0, Math.PI * 2);
    g.fillStyle = shown ? '#d4a23a' : 'rgba(43, 26, 18, 0.18)';
    g.fill();
    if (shown) {
      g.fillStyle = '#7a2a22';
      g.font = '28px system-ui, sans-serif';
      g.fillText(e.when, 92, y + 22);
      g.fillStyle = '#2b1a12';
      g.font = '600 36px Georgia, serif';
      g.fillText(e.short, 92, y + 64);
    } else {
      g.fillStyle = 'rgba(43, 26, 18, 0.35)';
      g.font = 'italic 30px Georgia, serif';
      g.fillText('turn a prayer wheel…', 92, y + 46);
    }
  });
  tex.needsUpdate = true;
}
