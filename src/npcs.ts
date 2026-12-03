import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { applyMaterials, findNode, spinner, SMOOTH, type Models } from './assets';
import { Figure } from './characters';
import { KORA_INNER, deg } from './layout';
import { Monk } from './monks';
import type { Physics } from './physics';
import type { PrayerWheel } from './world/prayerWheels';
import type { Courtyards, Spot } from './world/courtyards';

/** Beyond this distance (m) figures keep still: fog hides them and it saves the skinning. */
const ANIMATE_RANGE = 55;

interface Resident {
  figure: Figure;
  update(dt: number, ctx: Ctx): void;
}

interface Ctx {
  player: THREE.Vector3;
  reduced: boolean;
  /** Whether a point is near enough and on screen to be worth animating. */
  seen(p: THREE.Vector3, r?: number): boolean;
}

function place(f: Figure, s: Spot) {
  f.root.position.copy(s.pos);
  f.root.rotation.y = s.yaw;
}

/**
 * Everyone who lives in the monastery besides the visitor: monks and novices walking the
 * kora, the classroom, the debaters, the novices playing chase, the one feeding the dog, and
 * the elder at the gate. Behaviors are small state machines; nothing here can be pushed.
 */
export class Residents {
  walkers: Monk[] = [];
  people: Resident[] = [];
  greeter: Figure;
  /** Called on each debate clap (for sound), with where it happened. */
  onClap: ((at: THREE.Vector3) => void) | null = null;
  private frustum = new THREE.Frustum();
  private m = new THREE.Matrix4();
  private sphere = new THREE.Sphere();
  private dog: Dog;

  constructor(scene: THREE.Scene, physics: Physics, models: Models, yards: Courtyards) {
    // Six monks and two novices on the kora, spread around the ring.
    const kora: [number, 'monk' | 'novice'][] = [
      [22, 'monk'], [70, 'monk'], [150, 'monk'], [205, 'monk'], [260, 'monk'], [-100, 'monk'],
      [118, 'novice'], [-40, 'novice'],
    ];
    for (const [d, kind] of kora) {
      const m = new Monk(physics, deg(d), KORA_INNER + (kind === 'novice' ? 0.35 : 0.6), kind);
      physics.cameraIgnore.add(m.collider.handle);
      scene.add(m.figure.root);
      this.walkers.push(m);
    }
    const add = (r: Resident) => {
      scene.add(r.figure.root);
      this.people.push(r);
    };

    // Classroom: the teacher explains; the novices sit and listen.
    add(posed('monk', yards.classroom.teacher, 'Idle_Talking_Loop'));
    for (const s of yards.classroom.novices) add(posed('novice', s, 'Sitting_Idle_Loop', 0.8 + Math.random() * 0.4));

    // Debate: the defender sits; the questioner claps on each point, then waits for the answer.
    for (const p of yards.debate.pairs) {
      add(posed('monk', p.defender, 'Sitting_Idle_Loop'));
      add(new Questioner(p.questioner, (at) => this.onClap?.(at)));
    }

    // Two novices chasing each other around the tree.
    const chase = new Chase(physics, yards.chase.tree, yards.chase.radius);
    for (const f of chase.figures) scene.add(f.root);
    this.people.push(chase);

    // A novice kneeling to feed the temple dog.
    add(posed('novice', yards.dog.novice, 'Kneel_Loop', 1, true));
    this.dog = new Dog(models, yards.dog.dog);
    scene.add(this.dog.root);

    // The elder at the gate turns to greet visitors who come near.
    this.greeter = new Figure('monk');
    place(this.greeter, yards.greeter);
    this.greeter.pose('Idle_Loop');
    const g = yards.greeter;
    const greeter = this.greeter;
    add({
      figure: greeter,
      update(dt, ctx) {
        const d = ctx.player.distanceTo(g.pos);
        greeter.pose(d < 6 ? 'Idle_Talking_Loop' : 'Idle_Loop', { fade: 0.6 });
        // Turn a little toward the visitor while they're close.
        const want = d < 8 ? Math.atan2(ctx.player.x - g.pos.x, ctx.player.z - g.pos.z) : g.yaw;
        let dy = want - greeter.root.rotation.y;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        greeter.root.rotation.y += dy * Math.min(1, dt * 2);
        if (ctx.seen(g.pos)) greeter.animate(dt, 0, ctx.reduced);
      },
    });
  }

  update(dt: number, camera: THREE.Camera, player: THREE.Vector3, wheels: PrayerWheel[], reduced: boolean) {
    this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.m);
    const cam = camera.position;
    const ctx: Ctx = {
      player,
      reduced,
      seen: (p, r = 1.2) => {
        if (p.distanceTo(cam) > ANIMATE_RANGE) return false;
        this.sphere.center.set(p.x, p.y + 0.9, p.z);
        this.sphere.radius = r;
        return this.frustum.intersectsSphere(this.sphere);
      },
    };
    for (const w of this.walkers) w.update(dt, player, wheels, reduced, ctx.seen(w.figure.root.position));
    for (const p of this.people) p.update(dt, ctx);
    if (ctx.seen(this.dog.root.position)) this.dog.update(dt, reduced);
  }
}

/** Someone who holds one pose (seated, kneeling, talking). */
function posed(kind: 'monk' | 'novice', s: Spot, clip: string, speed = 1, pingPong = false): Resident {
  const f = new Figure(kind);
  place(f, s);
  f.pose(clip, { fade: 0.01, speed, pingPong });
  return {
    figure: f,
    update(dt, ctx) {
      if (ctx.seen(s.pos)) f.animate(dt, 0, ctx.reduced);
    },
  };
}

/**
 * The standing debater: a run of claps (raise the right hand high, strike the left palm),
 * then a pause to listen to the answer.
 */
class Questioner implements Resident {
  figure = new Figure('monk');
  private claps = 0;
  private wait = Math.random() * 3;
  private last = 0;

  constructor(private s: Spot, private clap: (at: THREE.Vector3) => void) {
    place(this.figure, s);
    this.figure.pose('Idle_Talking_Loop', { fade: 0.01 });
  }

  update(dt: number, ctx: Ctx) {
    const f = this.figure;
    if (f.posed === 'Debate_Clap') {
      // The palms meet just past the middle of the clip.
      const t = f.poseProgress();
      if (this.last < 0.53 && t >= 0.53) {
        this.clap(this.s.pos);
        if (--this.claps <= 0) {
          f.pose('Idle_Talking_Loop', { fade: 0.5 });
          this.wait = 2.5 + Math.random() * 4;
        }
      }
      this.last = t;
    } else if ((this.wait -= dt) <= 0) {
      this.claps = 1 + Math.floor(Math.random() * 3);
      f.pose('Debate_Clap', { fade: 0.3, speed: 0.95 + Math.random() * 0.15 });
      this.last = f.poseProgress();
    }
    // Always animated: the claps are heard even when the pair is off screen.
    f.animate(dt, 0, ctx.reduced);
  }
}

/**
 * Two novices running round a tree: one leads, the other closes in and drops back. Every so
 * often they stop to catch their breath, then set off the other way. They stop if the visitor
 * steps into their circle.
 */
class Chase implements Resident {
  figures = [new Figure('novice'), new Figure('novice')];
  figure = this.figures[0];
  private bodies: RAPIER.RigidBody[] = [];
  private a = Math.random() * Math.PI * 2;
  private gap = 1;
  private dir = 1;
  private run = 8;
  private rest = 0;
  private speed = 0;
  private t = 0;

  constructor(physics: Physics, private tree: THREE.Vector3, private r: number) {
    const R = physics.R;
    for (let i = 0; i < 2; i++) {
      const body = physics.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(tree.x + r, 0.6, tree.z));
      const c = physics.world.createCollider(R.ColliderDesc.capsule(0.35, 0.24), body);
      physics.noStand.add(c.handle);
      physics.cameraIgnore.add(c.handle);
      this.bodies.push(body);
    }
  }

  update(dt: number, ctx: Ctx) {
    this.t += dt;
    const toPlayer = Math.hypot(ctx.player.x - this.tree.x, ctx.player.z - this.tree.z);
    const blocked = Math.abs(toPlayer - this.r) < 1.1;
    if (this.rest > 0) {
      this.rest -= dt;
      if (this.rest <= 0) {
        this.dir = -this.dir;
        this.run = 7 + Math.random() * 7;
      }
    } else if ((this.run -= dt) <= 0) {
      this.rest = 2.5 + Math.random() * 3;
    }
    const running = this.rest <= 0 && !blocked;
    // The chaser gains and falls back; the leader's speed surges a little.
    this.gap = 0.75 + 0.35 * Math.sin(this.t * 0.9);
    const lead = running ? 2.2 + 0.3 * Math.sin(this.t * 1.7) : 0;
    this.speed += (lead - this.speed) * Math.min(1, dt * 3);
    this.a += (this.dir * this.speed * dt) / this.r;
    const angles = [this.a, this.a - this.dir * this.gap];
    const prev = this.figures.map((f) => f.root.position.clone());
    const show = ctx.seen(this.tree, 4);
    this.figures.forEach((f, i) => {
      const t = angles[i];
      const p = new THREE.Vector3(this.tree.x + Math.cos(t) * this.r, 0, this.tree.z + Math.sin(t) * this.r);
      const v = prev[i].distanceTo(p) / Math.max(dt, 1e-4);
      f.root.position.copy(p);
      if (running || v > 0.2) {
        // Face along the circle.
        f.root.rotation.y = Math.atan2(-Math.sin(t) * this.dir, Math.cos(t) * this.dir);
      } else {
        // Resting: face each other.
        const o = this.figures[1 - i].root.position;
        f.root.rotation.y = Math.atan2(o.x - p.x, o.z - p.z);
      }
      this.bodies[i].setNextKinematicTranslation({ x: p.x, y: 0.6, z: p.z });
      if (show) f.animate(dt, Math.min(v, 3), ctx.reduced);
    });
  }
}

/**
 * The temple dog, a small Lhasa Apso: breathes, dips its head to the bowl, looks up, and wags.
 * Built in Blender (props.glb) with head and tail as separate nodes.
 */
class Dog {
  root = new THREE.Group();
  private head: THREE.Object3D;
  private tail: THREE.Object3D;
  private body: THREE.Object3D;
  private t = Math.random() * 10;

  constructor(models: Models, s: Spot) {
    const src = findNode(models.props.scene, 'dog')!;
    const holder = new THREE.Group().add(src.clone(true));
    applyMaterials(holder, { smooth: true });
    holder.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.material = SMOOTH;
    });
    // Center it on its own feet (it was built beside the other props).
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(holder);
    const c = box.getCenter(new THREE.Vector3());
    holder.position.set(-c.x, -box.min.y, -c.z);
    this.body = holder;
    this.root.add(holder);
    this.root.position.copy(s.pos);
    this.root.rotation.y = s.yaw;
    this.root.updateMatrixWorld(true);
    const pivotOf = (name: string, f: (b: THREE.Box3) => THREE.Vector3) => {
      const n = findNode(holder, name)!;
      return spinner(n, f(new THREE.Box3().setFromObject(n)));
    };
    const back = new THREE.Vector3(0, 0, -1).applyQuaternion(this.root.quaternion);
    // Neck: behind and below the middle of the head. Tail: its root, at the back.
    this.head = pivotOf('dog_head', (b) => b.getCenter(new THREE.Vector3()).addScaledVector(back, 0.06).add(new THREE.Vector3(0, -0.04, 0)));
    this.tail = pivotOf('dog_tail', (b) => {
      const p = b.getCenter(new THREE.Vector3());
      p.y = b.min.y;
      return p.addScaledVector(back, b.getSize(new THREE.Vector3()).z * 0.4);
    });
    this.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
  }

  update(dt: number, reduced: boolean) {
    this.t += dt * (reduced ? 0.5 : 1);
    const t = this.t;
    // Eat for a few seconds, look up for a few.
    const eating = Math.sin(t * 0.55) > -0.2;
    const dip = eating ? 0.55 + Math.sin(t * 6) * 0.08 : -0.1 + Math.sin(t * 0.8) * 0.1;
    this.head.rotation.x += (dip - this.head.rotation.x) * Math.min(1, dt * 4);
    this.head.rotation.y = eating ? 0 : Math.sin(t * 0.7) * 0.4;
    this.tail.rotation.y = Math.sin(t * (eating ? 9 : 5)) * 0.45;
    this.body.scale.set(1, 1 + Math.sin(t * 3) * 0.015, 1);
  }
}
