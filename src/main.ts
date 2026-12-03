import * as THREE from 'three';
import '@fontsource/noto-serif-tibetan/600.css';
import './style.css';
import { BIO, INDOOR_KEYS, MANTRA_TIBETAN, PROJECTS, SACRED, type Panel } from './content';
import { Interiors } from './interior';
import type { Target } from './interactions';
import { Mala } from './mala';
import { buildPlaces } from './world/places';
import { Physics } from './physics';
import { Input } from './input';
import { Player } from './player';
import { FollowCamera } from './followCamera';
import { Residents } from './npcs';
import { buildCourtyards } from './world/courtyards';
import { KORA_RADIUS, KORA_WIDTH, SPAWN_ANGLE, clockwiseTangent, onKora } from './layout';
import { buildClouds, buildLights, buildScatter, buildTerrain } from './world/environment';
import { buildMonastery } from './world/monastery';
import { loadModels } from './assets';
import { setCharacterModels } from './characters';
import { SUN_DIR, buildMotes, buildSky, installHeightFog } from './atmosphere';
import { PostFX } from './postfx';
import { buildManiWall } from './world/maniWall';
import { wheelScreenDirection, type PrayerWheel } from './world/prayerWheels';
import { buildLampHall } from './world/lampHall';
import { buildFlags } from './world/flags';
import { TIBETAN_FONT } from './textures';
import { Sound, surfaceAt } from './audio';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// ---------- Settings (per-visitor conveniences only) ----------
type Quality = 'high' | 'low';
const store = {
  get(k: string) {
    try {
      return localStorage.getItem('kora.' + k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem('kora.' + k, v);
    } catch {
      /* private mode */
    }
  },
};
const isTouch = matchMedia('(pointer: coarse)').matches;
if (isTouch) document.body.classList.add('touch');
const prefersReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const settings = {
  quality: ((store.get('quality') as Quality) || (isTouch ? 'low' : 'high')) as Quality,
  reducedMotion: store.get('reducedMotion') ? store.get('reducedMotion') === '1' : prefersReduced,
  muted: store.get('muted') === '1',
  volume: Number(store.get('volume') ?? 0.8),
};

// ---------- Loading UI ----------
const progressEl = document.querySelector<HTMLElement>('.progress')!;
const fillEl = document.querySelector<HTMLElement>('.progress-fill')!;
const statusEl = document.querySelector<HTMLElement>('.status')!;
function progress(pct: number, text: string) {
  fillEl.style.width = pct + '%';
  progressEl.setAttribute('aria-valuenow', String(Math.round(pct)));
  statusEl.textContent = text;
}
if (isTouch) $('controls-hint').textContent = 'Joystick to walk · drag to look · tap the buttons to interact';

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r(null)));

async function boot() {
  progress(8, 'Loading Tibetan script…');
  try {
    await Promise.race([
      document.fonts.load(`600 48px ${TIBETAN_FONT}`, MANTRA_TIBETAN),
      new Promise((r) => setTimeout(r, 4000)),
    ]);
  } catch {
    /* fall back to whatever the system has */
  }

  progress(15, 'Starting physics…');
  const physics = new Physics();
  await physics.init();

  progress(20, 'Fetching the monastery…');
  const models = await loadModels((done, total) => progress(20 + (done / total) * 25, 'Fetching the monastery…'));
  setCharacterModels(models);

  progress(45, 'Raising the walls…');
  await nextFrame();
  const canvas = $<HTMLCanvasElement>('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMappingExposure = 1.0;
  installHeightFog();
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 5000);
  const fx = new PostFX(renderer, scene, camera);
  buildSky(scene);
  const motes = buildMotes(scene);
  const sun = buildLights(scene);
  buildTerrain(scene, physics);
  const clouds = buildClouds(scene);
  const monastery = buildMonastery(scene, physics, models);
  const wheels = monastery.wheels;
  const yards = buildCourtyards(scene, physics, models, monastery.obstacles);
  buildScatter(scene, physics, models, monastery.obstacles);

  progress(65, 'Carving mani stones…');
  await nextFrame();
  const mani = buildManiWall(scene, physics);
  const hall = buildLampHall(scene, physics, PROJECTS.length);
  const flags = buildFlags(scene, physics);

  progress(82, 'Monks are setting out on the kora…');
  await nextFrame();
  const spawn = onKora(SPAWN_ANGLE, KORA_RADIUS);
  const tan = clockwiseTangent(SPAWN_ANGLE);
  const facing = Math.atan2(tan.x, tan.z);
  const player = new Player(physics, spawn, facing);
  scene.add(player.figure.root);
  const residents = new Residents(scene, physics, models, yards);
  const monks = residents.walkers;

  // ---------- Sound (starts with the Enter click) ----------
  const sound = new Sound();
  player.figure.onStep = () => sound.step(surfaceAt(player.position), player.speed);
  player.onJump = () => sound.jump();
  player.onLand = (impact) => sound.land(surfaceAt(player.position), impact);
  residents.onClap = (at) => sound.clap(at);
  const wheelSounds = wheels.map((w) => ({ wheel: w, pos: w.worldPosition, speed: 0, turns: Math.floor(w.totalTurns) }));
  const follow = new FollowCamera(camera, physics, player.collider, facing + Math.PI);
  const input = new Input(canvas, $('joystick'), document.querySelector('.knob')!);

  function applyQuality() {
    const high = settings.quality === 'high';
    renderer.setPixelRatio(Math.min(devicePixelRatio, high ? 2 : 1));
    renderer.shadowMap.enabled = high;
    sun.castShadow = high;
    fx.enabled = high;
    // Post-processing does ACES itself; without it the renderer tone-maps directly.
    renderer.toneMapping = high ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    const scenes = interiors?.active ? [scene, interiors.active.scene] : [scene];
    for (const sc of scenes) sc.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((m) => (m.needsUpdate = true));
    });
    resize();
  }
  function applyMotion() {
    flags.setStill(settings.reducedMotion);
  }
  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    fx.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  // eslint-disable-next-line prefer-const
  let interiors: Interiors | undefined;
  applyQuality();
  applyMotion();

  // Warm up: compile shaders and render one frame behind the loading screen.
  physics.world.step();
  follow.update(0.016, player.position, player.facing, 0, true);
  renderer.compile(scene, camera);
  fx.render(0.016);

  progress(100, 'Ready.');
  const enter = $<HTMLButtonElement>('enter');
  enter.disabled = false;
  enter.focus();

  // ---------- Panels ----------
  const panel = $<HTMLDialogElement>('panel');
  const menu = $<HTMLDialogElement>('menu');
  function openPanel(p: Panel, opts: { playEmbed?: boolean } = {}) {
    $('panel-kicker').textContent = p.kicker ?? '';
    $('panel-title').textContent = p.title;
    const body = $('panel-body');
    body.replaceChildren(
      ...p.body.map((t) => {
        const el = document.createElement('p');
        // Show the Tibetan mantra in the Tibetan font.
        const parts = t.split(MANTRA_TIBETAN);
        parts.forEach((part, i) => {
          el.append(part);
          if (i < parts.length - 1) {
            const s = document.createElement('span');
            s.className = 'tibetan';
            s.lang = 'bo';
            s.textContent = MANTRA_TIBETAN;
            el.append(s);
          }
        });
        return el;
      }),
    );
    const links = $('panel-links');
    links.replaceChildren(
      ...(p.links ?? []).map((l) => {
        const a = document.createElement('a');
        a.href = l.href;
        a.textContent = l.label + ' ↗';
        a.target = '_blank';
        a.rel = 'noopener';
        return a;
      }),
    );
    const embed = $('panel-embed');
    embed.replaceChildren();
    embed.hidden = true;
    if (p.embed) {
      if (opts.playEmbed) showEmbed(p.embed.src, p.title);
      else {
        const b = document.createElement('button');
        b.className = 'btn primary';
        b.type = 'button';
        b.textContent = p.embed.label;
        b.addEventListener('click', () => {
          showEmbed(p.embed!.src, p.title);
          b.remove();
        });
        links.prepend(b);
      }
    }
    pauseInput();
    panel.showModal();
  }
  function showEmbed(src: string, title: string) {
    const embed = $('panel-embed');
    const f = document.createElement('iframe');
    f.src = src;
    f.title = title;
    f.loading = 'lazy';
    f.allow = 'fullscreen';
    embed.replaceChildren(f);
    embed.hidden = false;
  }
  function pauseInput() {
    input.enabled = false;
    input.releaseAll();
  }
  const resumeInput = () => {
    $('panel-embed').replaceChildren();
    input.enabled = true;
    canvas.focus({ preventScroll: true });
  };
  panel.addEventListener('close', resumeInput);
  menu.addEventListener('close', resumeInput);

  $('menu-btn').addEventListener('click', () => {
    pauseInput();
    menu.showModal();
  });
  menu.querySelectorAll<HTMLInputElement>('input[name=quality]').forEach((r) => {
    r.checked = r.value === settings.quality;
    r.addEventListener('change', () => {
      settings.quality = r.value as Quality;
      store.set('quality', settings.quality);
      applyQuality();
    });
  });
  const muteBtn = $<HTMLButtonElement>('mute-btn');
  const soundOn = $<HTMLInputElement>('sound-on');
  const volume = $<HTMLInputElement>('volume');
  volume.value = String(settings.volume);
  function setMuted(m: boolean) {
    settings.muted = m;
    store.set('muted', m ? '1' : '0');
    sound.setMuted(m);
    muteBtn.setAttribute('aria-pressed', String(m));
    muteBtn.setAttribute('aria-label', m ? 'Unmute sound' : 'Mute sound');
    soundOn.checked = !m;
  }
  setMuted(settings.muted);
  muteBtn.addEventListener('click', () => setMuted(!settings.muted));
  soundOn.addEventListener('change', () => setMuted(!soundOn.checked));
  volume.addEventListener('input', () => {
    settings.volume = Number(volume.value);
    store.set('volume', volume.value);
    sound.setVolume(settings.volume);
    if (settings.muted && settings.volume > 0) setMuted(false);
  });
  addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement | null;
    if (e.code === 'KeyM' && !e.repeat && !(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA'))) setMuted(!settings.muted);
  });
  const rm = $<HTMLInputElement>('reduce-motion');
  rm.checked = settings.reducedMotion;
  rm.addEventListener('change', () => {
    settings.reducedMotion = rm.checked;
    store.set('reducedMotion', rm.checked ? '1' : '0');
    applyMotion();
  });
  menu.querySelectorAll<HTMLButtonElement>('[data-open]').forEach((b) =>
    b.addEventListener('click', () => {
      menu.close();
      openPanel(b.dataset.open === 'bio' ? BIO : SACRED.kora);
    }),
  );

  let toastTimer = 0;
  function toast(text: string, ms = 3500) {
    const t = $('toast');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => (t.hidden = true), ms);
  }

  // ---------- Mala (progress) ----------
  const mala = new Mala($('mala'));
  const malaEl = $('mala');
  function discover(key: string) {
    const fresh = mala.discover(key);
    if (fresh) {
      malaEl.classList.remove('pulse');
      void malaEl.offsetWidth; // restart the animation
      malaEl.classList.add('pulse');
    }
    return fresh;
  }
  mala.onComplete = () =>
    window.setTimeout(() => toast('All 108 beads of the mala are full. Thank you for walking the kora.', 6000), 1500);
  const discovered = mala.found;

  // ---------- Interactables ----------
  const enterRoom = (room: 'temple' | 'medicine' | 'library', back: THREE.Vector3, facing: number) => void interiors!.enter(room, back, facing);
  const summary = () =>
    `Your mala: ${mala.beadsFilled} of 108 beads (${mala.found.size} things found). ` +
    (mala.beadsFilled >= 108 ? 'Every bead is full.' : 'There is more to find outside, whenever you come back.');
  const places = buildPlaces(scene, physics, yards, wheels, { openPanel, toast, discover, sound, enter: enterRoom });
  interiors = new Interiors({
    renderer,
    camera,
    fx,
    outdoors: scene,
    physics,
    player,
    follow,
    sound,
    fade: $('fade'),
    ctx: { openPanel, toast, discover, sound, enter: enterRoom, summary },
    busy: (on) => (on ? pauseInput() : (input.enabled = true)),
  });
  const rooms = interiors;
  /** The visitor turned a wheel (as opposed to a passing monk). */
  function spun(w: PrayerWheel) {
    discover('wheel');
    places.spun(w);
  }
  const targets: Target[] = [...places.targets];
  for (const w of wheels) {
    targets.push({
      kind: 'wheel',
      pos: w.worldPosition,
      range: w.byPassers ? 2.1 : 2.6,
      label: () => 'Spin the wheel',
      info: SACRED.prayerWheel,
      act: () => (w.push(1.2), spun(w)),
      hold: (dt) => w.push(5 * dt),
      wheel: w,
    });
  }
  for (const p of mani.stones) {
    targets.push({
      kind: 'mani',
      pos: p,
      range: 1.5,
      label: () => 'Mani stones',
      info: SACRED.maniStone,
      act: () => (discover('mani'), openPanel(SACRED.maniStone)),
    });
  }
  mala.register(...places.keys, 'wheel', 'mani', ...PROJECTS.map((_, i) => 'lamp' + i), ...INDOOR_KEYS);
  let litCount = 0;
  hall.lamps.forEach((lamp, i) => {
    const pos = lamp.group.getWorldPosition(new THREE.Vector3());
    const project = PROJECTS[i];
    targets.push({
      kind: 'lamp',
      pos,
      range: 1.9,
      label: () => (lamp.lit ? `Read: ${project.title}` : 'Light the lamp'),
      info: SACRED.butterLamp,
      act: () => {
        if (lamp.ignite(clock.elapsedTime)) {
          sound.ignite(pos);
          litCount++;
          discover('lamp' + i);
          // Let the flame catch before the panel opens.
          window.setTimeout(() => {
            openPanel(project);
            if (litCount === hall.lamps.length) toast(`All ${hall.lamps.length} lamps are lit. They will stay lit for your visit.`);
          }, 900);
        } else openPanel(project);
      },
    });
  });
  targets.push({
    kind: 'screen',
    pos: hall.screen,
    range: 2.0,
    label: () => 'Play Anatomy Type',
    act: () => openPanel(PROJECTS[0], { playEmbed: true }),
  });

  const promptEl = $('prompt');
  const actBtn = $<HTMLButtonElement>('act-touch');
  const infoBtn = $<HTMLButtonElement>('info-touch');
  let current: Target | null = null;
  let lastPromptKey = '';

  function nearest(): Target | null {
    const p = player.position.setY(1.1);
    const fwd = new THREE.Vector3(Math.sin(player.facing), 0, Math.cos(player.facing));
    let best: Target | null = null;
    let bestScore = Infinity;
    for (const t of rooms.inside ? rooms.targets : targets) {
      const d = new THREE.Vector3(t.pos.x - p.x, 0, t.pos.z - p.z);
      const dist = d.length();
      if (dist > t.range || Math.abs(t.pos.y - p.y) > 1.6) continue;
      const facingBonus = dist > 0.01 ? d.normalize().dot(fwd) : 1;
      const score = dist - facingBonus * 0.6 + (t.kind === 'mani' ? 0.8 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = t;
      }
    }
    return best;
  }

  function renderPrompt(t: Target | null) {
    const key = t ? t.kind + t.label() : '';
    if (key === lastPromptKey) return;
    lastPromptKey = key;
    if (!t) {
      promptEl.hidden = true;
      actBtn.hidden = infoBtn.hidden = true;
      return;
    }
    const main = t.kind === 'mani' ? 'Read about' : t.label();
    promptEl.replaceChildren();
    const a = document.createElement('span');
    a.innerHTML = isTouch ? '' : '<kbd>E</kbd>';
    a.append(t.kind === 'mani' ? 'About mani stones' : main);
    promptEl.append(a);
    if (t.info && t.kind !== 'mani' && !isTouch) {
      const b = document.createElement('span');
      b.innerHTML = '<kbd>I</kbd>';
      b.append('About');
      promptEl.append(b);
    }
    if (isTouch) {
      promptEl.hidden = true;
      actBtn.hidden = false;
      actBtn.textContent = t.button ? t.button() : t.kind === 'wheel' ? 'Spin' : t.kind === 'lamp' ? (t.label().startsWith('Light') ? 'Light' : 'Read') : t.kind === 'screen' ? 'Play' : 'About';
      infoBtn.hidden = !t.info || t.kind === 'mani';
    } else promptEl.hidden = false;
  }

  actBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    input.pressInteract();
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) actBtn.addEventListener(ev, () => input.releaseInteract());
  const jumpBtn = $<HTMLButtonElement>('jump-touch');
  jumpBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    input.pressJump();
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) jumpBtn.addEventListener(ev, () => input.releaseJump());
  actBtn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') input.pressInteract();
  });
  infoBtn.addEventListener('click', () => current?.info && openPanel(current.info));

  // Drag a wheel to spin it; tap a sacred object to learn about it.
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pick(e: PointerEvent) {
    ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    raycaster.far = 30;
    return raycaster;
  }
  input.pointerDownHook = (e) => {
    const rc = pick(e);
    for (const w of wheels) {
      if (w.worldPosition.distanceTo(player.position.setY(1.15)) > 5) continue;
      if (rc.intersectObject(w.drum, true).length) {
        const dir = wheelScreenDirection(w, camera);
        input.dragCapture = (dx, dy) => {
          const along = dx * dir.x + dy * dir.y;
          // With the turn: add momentum. Against it: brake, never reverse.
          w.push(along * 0.035);
          if (along > 0) spun(w);
        };
        return true;
      }
    }
    return false;
  };
  input.pointerTapHook = (e) => {
    const rc = pick(e);
    for (const w of wheels) if (rc.intersectObject(w.group, true).length) return openPanel(SACRED.prayerWheel);
    for (const l of hall.lamps) if (rc.intersectObject(l.group, true).length) return openPanel(SACRED.butterLamp);
  };

  // ---------- Kora direction hint ----------
  let lastAngle = Math.atan2(player.position.z, player.position.x);
  let ccwTime = 0;
  let lastHint = -999;
  function koraHint(dt: number) {
    const p = player.position;
    const r = Math.hypot(p.x, p.z);
    const a = Math.atan2(p.z, p.x);
    let da = a - lastAngle;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    lastAngle = a;
    const onPath = Math.abs(r - KORA_RADIUS) < KORA_WIDTH;
    if (onPath && da < -0.0005) ccwTime += dt;
    else ccwTime = Math.max(0, ccwTime - dt * 2);
    if (ccwTime > 2.5 && clock.elapsedTime - lastHint > 60) {
      lastHint = clock.elapsedTime;
      toast('The kora is walked clockwise, keeping the temple on your right. Monks will happily lead the way.', 5000);
    }
  }

  // ---------- Loop ----------
  // Visit clock (seconds since entering).
  const clock = { elapsedTime: 0, last: 0 };
  let started = false;
  let firstSpinNoted = false;

  function frame() {
    const t = performance.now() / 1000;
    const dt = Math.min(0.05, t - clock.last);
    clock.last = t;
    clock.elapsedTime += dt;
    const now = clock.elapsedTime;
    input.update();
    follow.orbit(input.look.x, input.look.y);
    if (input.zoom) follow.zoom(input.zoom);

    player.update(dt, input, follow.yaw, settings.reducedMotion);
    const pp = player.position;
    const inside = rooms.inside;
    if (!inside) residents.update(dt, camera, pp, wheels, settings.reducedMotion);
    physics.world.step();
    player.syncFigure();

    // Interaction
    current = input.enabled ? nearest() : null;
    renderPrompt(current);
    if (current) {
      if (input.interactPressed) current.act();
      if (input.interactHeld && current.hold) current.hold(dt);
      if (input.infoPressed && current.info) openPanel(current.info);
      player.figure.reach = current.kind === 'wheel' && input.interactHeld ? 1 : player.figure.reach * 0.9;
      if (current.kind === 'wheel' && current.wheel!.speed > 1 && !firstSpinNoted) {
        firstSpinNoted = true;
        toast('Wheels turn only clockwise. Push against one and it slows, but never reverses.', 4500);
      }
    } else player.figure.reach *= 0.9;
    input.consume();

    for (const w of wheels) w.update(dt);
    places.update(dt);
    for (const ws of wheelSounds) {
      ws.speed = ws.wheel.speed;
      const turns = Math.floor(ws.wheel.totalTurns);
      // Each wheel strikes its bell once per turn.
      if (turns !== ws.turns) {
        ws.turns = turns;
        sound.wheelBell(ws.pos, !ws.wheel.byPassers);
      }
    }
    sound.update(dt, camera, wheelSounds);
    if (inside) rooms.update(dt, now, settings.reducedMotion);
    else {
      flags.setWind(sound.gust);
      for (const l of hall.lamps) l.update(now, settings.reducedMotion);
      hall.incense.update(settings.reducedMotion ? dt * 0.4 : dt);
      flags.update(now);
      clouds.update(dt);
      motes.update(dt, now, pp, settings.reducedMotion);
      koraHint(dt);
      // Fetch a hall's code while the visitor walks up to its door.
      if (pp.x > 0 && pp.x < 30 && Math.abs(pp.z) < 12) rooms.preload('temple');
      else if (pp.z < -45 && Math.abs(pp.x) < 14) rooms.preload('medicine');
      else if (pp.x < -45 && Math.abs(pp.z) < 14) rooms.preload('library');

      // Keep the shadow camera centered on the player.
      sun.target.position.copy(pp);
      sun.position.copy(pp).addScaledVector(SUN_DIR, 80);
    }

    follow.update(dt, player.position, player.facing, player.speed);
    fx.render(dt);
    requestAnimationFrame(frame);
  }

  enter.addEventListener('click', () => {
    if (started) return;
    started = true;
    sound.start(settings.volume, settings.muted);
    $('loading').classList.add('gone');
    $('loading').setAttribute('aria-hidden', 'true');
    setTimeout(() => $('loading').remove(), 700);
    $('hud').hidden = false;
    clock.last = performance.now() / 1000;
    requestAnimationFrame(frame);
    openPanel(BIO);
  });

  // Debug hooks for automated checks.
  (window as unknown as { kora: unknown }).kora = { player, wheels, hall, monks, residents, sound, follow, input, discovered, mala, places, interiors: rooms };
}

boot().catch((err) => {
  console.error(err);
  progress(100, 'Sorry, the 3D monastery could not start on this device.');
  const enter = $<HTMLButtonElement>('enter');
  enter.replaceWith(
    Object.assign(document.createElement('a'), {
      className: 'btn primary',
      href: './simple/',
      textContent: 'Open the simple site',
    }),
  );
});
