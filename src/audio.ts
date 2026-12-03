import * as THREE from 'three';
import { KORA_RADIUS, KORA_WIDTH, LAMP_HALL } from './layout';

/**
 * Every sound in Kora, synthesized with the Web Audio API (no sound files): wind, prayer
 * wheel bells, singing bowls, a distant temple bell, butter lamps catching, footsteps,
 * debate claps and the low chant from the temple. Sounds in the world are positioned in 3D
 * around the camera.
 *
 * Jigme's own chant recording replaces the synthesized drone if it is saved as
 * src/sounds/chant.mp3 (picked up at build time, so there's no failed request without it).
 */
const CHANT_FILE = Object.values(
  import.meta.glob('./sounds/chant.{mp3,ogg,m4a,wav}', { query: '?url', import: 'default', eager: true }),
)[0] as string | undefined;

export type Surface = 'dirt' | 'grass' | 'stone' | 'wood';

/** What's underfoot at a point in the monastery. */
export function surfaceAt(p: THREE.Vector3): Surface {
  if (p.z > 500) return p.x < -100 ? 'wood' : 'stone'; // inside a hall (the library has wooden floors)
  const r = Math.hypot(p.x, p.z);
  if (p.y > 0.08) return 'stone'; // platforms, plinths and steps
  if (Math.abs(r - KORA_RADIUS) < KORA_WIDTH / 2 + 0.2) return 'dirt';
  if (p.x > 13 && p.x < 67 && Math.abs(p.z) < 2) return 'dirt'; // the path to the temple
  if (Math.abs(p.x - LAMP_HALL.x) < LAMP_HALL.width / 2 && Math.abs(p.z - LAMP_HALL.z) < LAMP_HALL.depth / 2) return 'wood';
  return 'grass';
}

const TEMPLE = new THREE.Vector3(0, 5, 0);

export class Sound {
  ctx: AudioContext | null = null;
  /** Wind strength 0..1, for the prayer flags. */
  gust = 0.5;
  private master!: GainNode;
  private outdoor!: GainNode;
  private outdoorFilter!: BiquadFilterNode;
  /** Indoors: sounds made inside a hall, dry plus a stone-hall reverb. */
  private indoor!: GainNode;
  private inside = false;
  /** Where the chant (and the occasional bowl) comes from: the temple, or the hall you're in. */
  private chantAt = TEMPLE.clone();
  private chantPan?: PannerNode;
  private noise!: AudioBuffer;
  private windGain: GainNode[] = [];
  private windBand: BiquadFilterNode[] = [];
  private whir?: { gain: GainNode; pan: PannerNode; band: BiquadFilterNode };
  private chant?: { gain: GainNode; formants: BiquadFilterNode[]; voices: OscillatorNode[] };
  private t = 0;
  private nextPhrase = 0;
  private nextBell = 20;
  private nextBowl = 9;
  private vowel = 0;
  private volume = 0.8;
  private muted = false;

  /** Start on a user gesture (the Enter button). Safe to call more than once. */
  start(volume: number, muted: boolean) {
    this.volume = volume;
    this.muted = muted;
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = this.level();
    // A gentle limiter so piled-up bells never clip.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.ratio.value = 6;
    this.master.connect(comp).connect(ctx.destination);
    // Everything outdoors goes through one filter, closed down when indoors.
    this.outdoorFilter = ctx.createBiquadFilter();
    this.outdoorFilter.type = 'lowpass';
    this.outdoorFilter.frequency.value = 18000;
    this.outdoor = ctx.createGain();
    this.outdoor.connect(this.outdoorFilter).connect(this.master);
    this.indoor = ctx.createGain();
    this.indoor.connect(this.master);
    const verb = ctx.createConvolver();
    verb.buffer = this.hallImpulse(2.8);
    const wet = ctx.createGain();
    wet.gain.value = 0.45;
    this.indoor.connect(verb).connect(wet).connect(this.master);

    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    this.buildWind();
    this.buildWhir();
    if (CHANT_FILE) void this.loadChant(CHANT_FILE);
    else this.buildChant();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void ctx.suspend();
      else void ctx.resume();
    });
  }

  setVolume(v: number) {
    this.volume = v;
    this.applyLevel();
  }
  setMuted(m: boolean) {
    this.muted = m;
    this.applyLevel();
  }
  private level() {
    return this.muted ? 0 : this.volume * this.volume; // perceptual curve
  }
  private applyLevel() {
    if (this.ctx) this.master.gain.setTargetAtTime(this.level(), this.ctx.currentTime, 0.05);
  }

  /**
   * Go inside a hall (or back out): the outside world is muffled, new sounds ring in the hall,
   * and the chant moves to `chant` (the assembly), or back to the temple outside.
   */
  setIndoors(inside: boolean, chant?: THREE.Vector3) {
    this.inside = inside;
    this.chantAt.copy(inside && chant ? chant : TEMPLE);
    if (!this.ctx) return;
    this.outdoorFilter.frequency.setTargetAtTime(inside ? 700 : 18000, this.ctx.currentTime, 0.25);
    if (this.chantPan) {
      setPos(this.chantPan, this.chantAt);
      this.chantPan.disconnect();
      // A hall without a chant still hears the temple's, muffled, from outside.
      this.chantPan.connect(inside && chant ? this.indoor : this.outdoor);
      this.chantPan.refDistance = inside && chant ? 6 : 9;
    }
  }

  /** A decaying noise burst: the reverb of a big stone hall. */
  private hallImpulse(seconds: number) {
    const ctx = this.ctx!;
    const n = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3) * (i < ctx.sampleRate * 0.012 ? i / (ctx.sampleRate * 0.012) : 1);
    }
    return buf;
  }

  // ------------------------------------------------------------------ building blocks

  private noiseSource(rate = 1) {
    const s = this.ctx!.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    s.playbackRate.value = rate;
    s.loopStart = Math.random();
    s.start(0, Math.random() * 1.9);
    return s;
  }

  /** A panner at a point in the world. */
  private at(p: THREE.Vector3, ref = 3, rolloff = 1.2) {
    const pan = this.ctx!.createPanner();
    pan.panningModel = 'equalpower';
    pan.distanceModel = 'inverse';
    pan.refDistance = ref;
    pan.rolloffFactor = rolloff;
    pan.maxDistance = 400;
    setPos(pan, p);
    pan.connect(this.inside ? this.indoor : this.outdoor);
    return pan;
  }

  /** A struck metal sound: inharmonic partials with their own decays. */
  private strike(p: THREE.Vector3, f0: number, partials: [number, number, number][], gain: number, ref = 3, when = 0) {
    const ctx = this.ctx!;
    const t0 = ctx.currentTime + when;
    const out = ctx.createGain();
    out.gain.value = gain;
    out.connect(this.at(p, ref));
    let end = 0;
    for (const [ratio, amp, decay] of partials) {
      const o = ctx.createOscillator();
      o.frequency.value = f0 * ratio * (1 + (Math.random() - 0.5) * 0.004);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(amp, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
      o.connect(g).connect(out);
      o.start(t0);
      o.stop(t0 + decay + 0.05);
      end = Math.max(end, decay);
    }
    return t0 + end;
  }

  /** A burst of filtered noise (footsteps, claps, the lamp catching). */
  private burst(p: THREE.Vector3 | null, type: BiquadFilterType, freq: number, q: number, gain: number, attack: number, decay: number, rate = 1) {
    const ctx = this.ctx!;
    const t0 = ctx.currentTime;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    s.playbackRate.value = rate;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
    s.connect(f).connect(g).connect(p ? this.at(p, 2) : this.inside ? this.indoor : this.outdoor);
    s.start(t0, Math.random() * 1.5);
    s.stop(t0 + attack + decay + 0.05);
    return f;
  }

  // ------------------------------------------------------------------ ambience

  private buildWind() {
    const ctx = this.ctx!;
    // Two bands of noise, one per ear, so the wind moves around you.
    for (const side of [-0.7, 0.7]) {
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 500;
      band.Q.value = 0.8;
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 1600;
      const g = ctx.createGain();
      g.gain.value = 0;
      const pan = ctx.createStereoPanner();
      pan.pan.value = side;
      this.noiseSource(side < 0 ? 0.9 : 1.1).connect(band).connect(low).connect(g).connect(pan).connect(this.outdoor);
      this.windGain.push(g);
      this.windBand.push(band);
    }
  }

  /** The low rumble of a spinning wheel, following whichever is turning nearest. */
  private buildWhir() {
    const ctx = this.ctx!;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 180;
    band.Q.value = 1.4;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const pan = this.at(new THREE.Vector3(), 2.5, 1.6);
    this.noiseSource(0.5).connect(band).connect(gain).connect(pan);
    this.whir = { gain, pan, band };
  }

  /**
   * A low chant drone from the temple: two voices a fifth below the bass monks' usual pitch,
   * shaped by vowel formants that drift from "om" to "ah" to "hung", in breath-long phrases.
   */
  private buildChant() {
    const ctx = this.ctx!;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const pan = (this.chantPan = this.at(this.chantAt, 9, 1.1));
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    lp.connect(gain).connect(pan);
    const formants = [0, 1, 2].map((i) => {
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = [7, 9, 12][i];
      const g = ctx.createGain();
      g.gain.value = [1, 0.5, 0.18][i];
      f.connect(g).connect(lp);
      return f;
    });
    const voices: OscillatorNode[] = [];
    for (const [freq, amp] of [
      [65.4, 0.5], // C2
      [65.9, 0.4],
      [98.2, 0.18], // a soft fifth above
    ]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = freq;
      const vib = ctx.createOscillator();
      vib.frequency.value = 4.6 + Math.random();
      const vg = ctx.createGain();
      vg.gain.value = freq * 0.004;
      vib.connect(vg).connect(o.frequency);
      vib.start();
      const g = ctx.createGain();
      g.gain.value = amp;
      o.connect(g);
      for (const f of formants) g.connect(f);
      o.start();
      voices.push(o);
    }
    this.chant = { gain, formants, voices };
    this.setVowel(0);
  }

  private async loadChant(url: string) {
    const ctx = this.ctx!;
    try {
      const buf = await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
      const s = ctx.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      const g = ctx.createGain();
      g.gain.value = 0.9;
      s.connect(g).connect((this.chantPan = this.at(this.chantAt, 9, 1.1)));
      s.start();
    } catch {
      this.buildChant();
    }
  }

  /** Vowel formants (Hz): o, a, u (as in om, ah, hung). */
  private setVowel(k: number) {
    if (!this.chant) return;
    const V = [
      [450, 800, 2830],
      [700, 1220, 2600],
      [325, 700, 2530],
    ];
    const v = V[k % 3];
    const t = this.ctx!.currentTime;
    this.chant.formants.forEach((f, i) => f.frequency.setTargetAtTime(v[i], t, 0.4));
  }

  // ------------------------------------------------------------------ per frame

  update(dt: number, camera: THREE.Camera, spinning: { pos: THREE.Vector3; speed: number }[]) {
    this.t += dt;
    const t = this.t;
    // Wind: slow gusts from a few incommensurate swells (the flags follow it even when muted).
    this.gust = THREE.MathUtils.clamp(0.5 + 0.22 * Math.sin(t * 0.13) + 0.16 * Math.sin(t * 0.31 + 1) + 0.12 * Math.sin(t * 0.83 + 2), 0, 1);
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // Listener follows the camera.
    camera.getWorldPosition(_p);
    camera.getWorldDirection(_f);
    const L = ctx.listener;
    if (L.positionX) {
      L.positionX.setTargetAtTime(_p.x, now, 0.02);
      L.positionY.setTargetAtTime(_p.y, now, 0.02);
      L.positionZ.setTargetAtTime(_p.z, now, 0.02);
      L.forwardX.setTargetAtTime(_f.x, now, 0.02);
      L.forwardY.setTargetAtTime(_f.y, now, 0.02);
      L.forwardZ.setTargetAtTime(_f.z, now, 0.02);
      L.upX.value = 0;
      L.upY.value = 1;
      L.upZ.value = 0;
    } else {
      L.setPosition(_p.x, _p.y, _p.z);
      L.setOrientation(_f.x, _f.y, _f.z, 0, 1, 0);
    }

    this.windGain.forEach((g, i) => {
      const local = this.gust * (0.85 + 0.15 * Math.sin(t * 0.5 + i * 2));
      g.gain.setTargetAtTime(0.12 + local * 0.38, now, 0.3);
      this.windBand[i].frequency.setTargetAtTime(320 + local * 520, now, 0.4);
    });

    // Whir of the nearest spinning wheel.
    if (this.whir) {
      let best: { pos: THREE.Vector3; speed: number } | null = null;
      let bestD = Infinity;
      for (const w of spinning) {
        const d = w.pos.distanceToSquared(_p) / Math.max(w.speed, 0.01);
        if (w.speed > 0.3 && d < bestD) (bestD = d), (best = w);
      }
      const level = best ? Math.min(1, best.speed / 7) * 0.35 : 0;
      this.whir.gain.gain.setTargetAtTime(level, now, 0.15);
      if (best) {
        setPos(this.whir.pan, best.pos);
        this.whir.band.frequency.setTargetAtTime(120 + best.speed * 25, now, 0.2);
      }
    }

    // Chant phrases: swell in, hold for a breath, fall away, pause.
    if (this.chant && t >= this.nextPhrase) {
      const hold = 5 + Math.random() * 3;
      const g = this.chant.gain.gain;
      g.cancelScheduledValues(now);
      g.setTargetAtTime(0.55, now, 0.35);
      g.setTargetAtTime(0, now + hold, 0.4);
      this.setVowel(this.vowel++);
      const v = this.vowel;
      setTimeout(() => this.vowel === v && this.setVowel(this.vowel + 1), hold * 450);
      this.nextPhrase = t + hold + 1.6 + Math.random();
    }

    // Now and then: a singing bowl from the temple, a deep bell from far off.
    if (t >= this.nextBowl) {
      const o = this.inside ? new THREE.Vector3((Math.random() - 0.5) * 10, 0, (Math.random() - 0.5) * 10) : new THREE.Vector3(6, -3, (Math.random() - 0.5) * 8);
      this.bowl(this.chantAt.clone().add(o), 0.5);
      this.nextBowl = t + 30 + Math.random() * 40;
    }
    if (t >= this.nextBell) {
      const a = Math.random() * Math.PI * 2;
      this.strike(new THREE.Vector3(Math.cos(a) * 140, 30, Math.sin(a) * 140), 98, [
        [1, 0.5, 7],
        [2.0, 0.3, 5],
        [2.76, 0.25, 4],
        [5.4, 0.1, 2],
      ], 1.4, 40);
      this.nextBell = t + 45 + Math.random() * 60;
    }
  }

  // ------------------------------------------------------------------ events

  /** The little bell a prayer wheel strikes once per turn. `big` for the chapel wheels. */
  wheelBell(p: THREE.Vector3, big: boolean) {
    if (!this.ctx) return;
    const f = big ? 1046 : 1975 * (0.97 + Math.random() * 0.06);
    this.strike(p, f, [
      [1, 0.5, big ? 2.2 : 1.1],
      [2.32, 0.22, big ? 1.4 : 0.7],
      [4.25, 0.1, 0.4],
      [6.63, 0.05, 0.25],
    ], big ? 0.5 : 0.32, 2.5);
  }

  /** The big bronze bell by the stupa: a deep strike with a long hum. */
  bigBell(p: THREE.Vector3) {
    if (!this.ctx) return;
    this.strike(p, 174, [
      [0.5, 0.35, 8], // hum
      [1, 0.5, 6],
      [1.19, 0.25, 4], // minor third
      [1.5, 0.15, 3],
      [2.0, 0.2, 3.5],
      [2.67, 0.08, 1.5],
    ], 1.1, 6);
    this.burst(p, 'bandpass', 2500, 1, 0.25, 0.002, 0.05);
  }

  /** A singing bowl: slowly beating partials and a long ring. */
  bowl(p: THREE.Vector3, gain = 0.6) {
    if (!this.ctx) return;
    const f = 216 * (0.95 + Math.random() * 0.1);
    this.strike(p, f, [
      [1, 0.45, 9],
      [1.004, 0.4, 8], // beats against the fundamental
      [2.71, 0.22, 6],
      [2.716, 0.18, 6],
      [5.1, 0.08, 3],
    ], gain, 6);
  }

  /** A butter lamp catching: a soft breath of flame and a bowl's ring. */
  ignite(p: THREE.Vector3) {
    if (!this.ctx) return;
    const f = this.burst(p, 'lowpass', 300, 0.7, 0.5, 0.05, 0.5, 0.6);
    f.frequency.setTargetAtTime(1400, this.ctx.currentTime, 0.12);
    this.bowl(p, 0.35);
  }

  /** One footfall on a surface, louder when running. */
  step(surface: Surface, speed: number) {
    if (!this.ctx) return;
    const v = Math.min(1, 0.35 + speed / 6);
    if (surface === 'grass') this.burst(null, 'highpass', 2400, 0.6, 0.06 * v, 0.01, 0.09);
    else if (surface === 'stone') this.burst(null, 'bandpass', 1500, 1.2, 0.16 * v, 0.003, 0.05, 1.4);
    else if (surface === 'wood') this.burst(null, 'bandpass', 420, 2, 0.26 * v, 0.004, 0.08, 0.8);
    else this.burst(null, 'bandpass', 900, 0.9, 0.13 * v, 0.006, 0.07);
  }

  land(surface: Surface, impact: number) {
    if (!this.ctx) return;
    this.step(surface, 6);
    this.burst(null, 'lowpass', 180, 0.8, 0.25 * impact, 0.005, 0.18);
  }

  /** A short swish of robes. */
  jump() {
    if (!this.ctx) return;
    this.burst(null, 'bandpass', 1100, 0.8, 0.05, 0.05, 0.15);
  }

  /** The debate clap: a sharp, flat slap of palms. */
  clap(p: THREE.Vector3) {
    if (!this.ctx) return;
    this.burst(p.clone().setY(1.3), 'bandpass', 1300, 1.1, 0.9, 0.002, 0.07, 1.2);
  }
}

const _p = new THREE.Vector3();
const _f = new THREE.Vector3();

function setPos(pan: PannerNode, p: THREE.Vector3) {
  if (pan.positionX) {
    pan.positionX.value = p.x;
    pan.positionY.value = p.y;
    pan.positionZ.value = p.z;
  } else pan.setPosition(p.x, p.y, p.z);
}
