import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { applyMaterials, findNode, spinner, type Models } from './assets';

type Kind = 'jigme' | 'monk';

/** The rig is 1.83 m tall; Kora's characters are a little smaller and chunkier. */
const SCALE = 0.92;

/**
 * Natural ground speed of each locomotion clip at SCALE, measured from the foot travel in
 * Blender. Playback rate follows the actual speed so feet don't slide.
 */
const NATURAL = { walk: 0.85, jog: 2.9, sprint: 3.7 };

const RIGHT_ARM = ['DEF-shoulderR', 'DEF-upper_armR', 'DEF-forearmR', 'DEF-handR'];

let models: Models | null = null;
const clipCache = new Map<string, THREE.AnimationClip>();

/** Give the figure factory the loaded models (call once before creating figures). */
export function setCharacterModels(m: Models) {
  models = m;
}

function clip(name: string) {
  const c = models!.anims.animations.find((a) => a.name === name);
  if (!c) throw new Error(`missing animation ${name}`);
  return c;
}

/** A copy of a clip with only (keep=true) or without (keep=false) the given bones' tracks. */
function filtered(name: string, bones: string[], keep: boolean) {
  const key = `${name}|${keep}|${bones.join()}`;
  let c = clipCache.get(key);
  if (!c) {
    const src = clip(name);
    const tracks = src.tracks.filter((t) => bones.includes(t.name.split('.')[0]) === keep);
    c = new THREE.AnimationClip(`${name}${keep ? '+' : '-'}`, src.duration, tracks);
    clipCache.set(key, c);
  }
  return c;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _pq = new THREE.Quaternion();
const _wq = new THREE.Quaternion();

/**
 * A rigged, smooth-shaded character built in Blender on the Universal Animation Library
 * skeleton (CC0). Idle, walk, jog and sprint blend by speed. Faces +Z.
 *
 * Jigme carries a hand prayer wheel in his right hand that spins as he walks; monks walk
 * with the formal walk. `reach` (0..1) stretches an arm out to turn a big prayer wheel.
 */
export class Figure {
  root = new THREE.Group();
  /** Arm reach toward a prayer wheel, 0..1. */
  reach = 0;
  private model: THREE.Object3D;
  private mixer: THREE.AnimationMixer;
  private loco: { action: THREE.AnimationAction; at: number; natural: number }[];
  private phase = Math.random();
  private reachArm: THREE.Bone[];
  private hand?: THREE.Bone;
  private forearm?: THREE.Bone;
  private handWheel?: THREE.Object3D;
  private handDrum?: THREE.Object3D;
  private time = Math.random() * 10;
  /** Where the reaching hand goes, in the figure's frame (its right side is -X). */
  private reachTarget: THREE.Vector3;

  constructor(kind: Kind) {
    if (!models) throw new Error('setCharacterModels() first');
    const jigme = kind === 'jigme';
    this.model = SkeletonUtils.clone(models[kind].scene);
    this.model.scale.setScalar(SCALE);
    applyMaterials(this.model, { smooth: true });
    this.model.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) {
        o.frustumCulled = false; // bounds follow the bind pose, not the animation
        o.receiveShadow = false;
      }
    });
    this.root.add(this.model);
    this.mixer = new THREE.AnimationMixer(this.model);

    // Jigme's right arm is held forward with the hand wheel; it plays from its own clip.
    const strip = jigme ? RIGHT_ARM : [];
    const make = (name: string) => this.mixer.clipAction(strip.length ? filtered(name, strip, false) : clip(name));
    const idle = make('Idle_Loop');
    const walk = make(jigme ? 'Walk_Loop' : 'Walk_Formal_Loop');
    this.loco = [
      { action: idle, at: 0, natural: 0 },
      { action: walk, at: NATURAL.walk, natural: NATURAL.walk },
    ];
    if (jigme) {
      this.loco.push(
        { action: make('Jog_Fwd_Loop'), at: NATURAL.jog, natural: NATURAL.jog },
        { action: make('Sprint_Loop'), at: 5.6, natural: NATURAL.sprint },
      );
      const arm = this.mixer.clipAction(filtered('Idle_Torch_Loop', RIGHT_ARM, true));
      arm.play();
    }
    for (const l of this.loco) {
      l.action.play();
      l.action.setEffectiveWeight(0);
    }
    idle.setEffectiveWeight(1);

    const bone = (n: string) => findNode(this.model, n) as THREE.Bone | undefined;
    // Monks turn wheels with the right hand; Jigme's right hand holds his own wheel, so he uses the left.
    const side = jigme ? 'L' : 'R';
    this.reachTarget = jigme ? new THREE.Vector3(-0.12, 1.2, 0.72) : new THREE.Vector3(-0.4, 1.12, 0.62);
    this.reachArm = [bone(`DEF-upper_arm${side}`), bone(`DEF-forearm${side}`), bone(`DEF-hand${side}`)].filter(Boolean) as THREE.Bone[];

    if (jigme) {
      this.hand = bone('DEF-handR');
      this.forearm = bone('DEF-forearmR');
      const src = findNode(models.props.scene, 'prayer_wheel_hand')!;
      // Wrap the prop: its own node carries the meshopt dequantization transform.
      const w = new THREE.Group().add(src.clone(true));
      w.scale.setScalar(SCALE);
      applyMaterials(w, { smooth: true });
      w.updateMatrixWorld(true);
      const drum = findNode(w, 'prayer_wheel_hand_drum');
      // The drum turns on the handle's axis (x = z = 0 in prop space).
      if (drum) this.handDrum = spinner(drum, w.localToWorld(new THREE.Vector3(0, 0.06, 0)));
      this.handWheel = w;
      this.root.add(w);
    }
  }

  /** Blend locomotion by ground speed (m/s), then pose the arms. */
  animate(dt: number, speed: number, reducedMotion: boolean) {
    this.time += dt;
    // 1D blend between the two clips that bracket the current speed.
    const L = this.loco;
    let i = 0;
    while (i < L.length - 2 && speed > L[i + 1].at) i++;
    const a = L[i];
    const b = L[i + 1];
    const k = THREE.MathUtils.clamp((speed - a.at) / (b.at - a.at), 0, 1);
    for (const l of L) l.action.setEffectiveWeight(l === a ? 1 - k : l === b ? k : 0);

    // Shared gait phase so blended cycles stay in step; cadence follows the speed.
    const moving = L.slice(1);
    let period = 0;
    let wsum = 0;
    for (const l of moving) {
      const w = l.action.getEffectiveWeight();
      if (w <= 0) continue;
      const rate = THREE.MathUtils.clamp(Math.max(speed, 0.3) / l.natural, 0.55, 1.45);
      period += w * (l.action.getClip().duration / rate);
      wsum += w;
    }
    if (wsum > 0) this.phase = (this.phase + dt / (period / wsum)) % 1;
    for (const l of moving) l.action.time = this.phase * l.action.getClip().duration;
    for (const l of moving) l.action.timeScale = 0;
    L[0].action.timeScale = reducedMotion ? 0.5 : 1;
    this.mixer.update(dt);
    this.model.updateMatrixWorld(true);

    if (this.reach > 0.01) this.poseReach();
    this.placeHandWheel(dt, speed);
  }

  /** Swing the reaching arm toward a point in front, just right of the chest. */
  private poseReach() {
    const target = this.root.localToWorld(_c.copy(this.reachTarget));
    for (let j = 0; j < 2; j++) {
      const bone = this.reachArm[j];
      const next = this.reachArm[j + 1];
      if (!bone || !next) break;
      bone.getWorldPosition(_a);
      next.getWorldPosition(_b);
      const cur = _b.sub(_a).normalize();
      const want = _c.clone().sub(_a).normalize();
      _q.setFromUnitVectors(cur, want);
      _q.slerp(new THREE.Quaternion(), 1 - this.reach);
      // world rotation delta -> local
      bone.getWorldQuaternion(_wq);
      (bone.parent as THREE.Object3D).getWorldQuaternion(_pq);
      bone.quaternion.copy(_pq.invert().multiply(_q.multiply(_wq)));
      bone.updateMatrixWorld(true);
      _c.copy(target);
    }
  }

  /** Keep the hand wheel upright in Jigme's fist and spin it clockwise as he walks. */
  private placeHandWheel(dt: number, speed: number) {
    if (!this.handWheel || !this.hand || !this.forearm) return;
    this.hand.getWorldPosition(_a);
    this.forearm.getWorldPosition(_b);
    // A little past the wrist, into the fist.
    _a.addScaledVector(_a.clone().sub(_b).normalize(), 0.07 * SCALE);
    this.root.worldToLocal(_a);
    this.handWheel.position.copy(_a);
    this.handWheel.position.y += 0.07 * SCALE; // grip the middle of the handle
    // Upright with a slight outward tilt, the way it is held while walking.
    this.handWheel.rotation.set(0.12, 0, -0.18);
    if (this.handDrum) this.handDrum.rotation.y -= dt * (2.2 + speed * 1.8);
  }
}
