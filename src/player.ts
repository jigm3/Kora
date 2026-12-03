import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { Figure } from './characters';
import type { Input } from './input';
import type { Physics } from './physics';

const WALK = 3.2;
const SPRINT = 6.2;
const HALF = 0.55;
const RADIUS = 0.3;
/** Jump: about 1 m apex, a quicker fall, and forgiving timing at ledges and on landing. */
const JUMP_V = 4.9;
const RISE_G = 12;
const FALL_G = 22;
const CUT_G = 30; // rising with the button released: a shorter hop
const COYOTE = 0.12;
const BUFFER = 0.12;

export class Player {
  figure = new Figure('jigme');
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  private controller: RAPIER.KinematicCharacterController;
  private vel = new THREE.Vector3();
  private vy = 0;
  private sinceGround = 0;
  private sinceJumpPress = 1;
  private airborne = false;
  private peakY = 0;
  private ray?: RAPIER.Ray;
  facing = 0;
  speed = 0;
  grounded = true;
  onJump: (() => void) | null = null;
  onLand: ((impact: number) => void) | null = null;

  constructor(private physics: Physics, spawn: THREE.Vector3, facing: number) {
    const R = physics.R;
    this.body = physics.world.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y + HALF + RADIUS + 0.05, spawn.z),
    );
    this.collider = physics.world.createCollider(R.ColliderDesc.capsule(HALF, RADIUS), this.body);
    this.controller = physics.world.createCharacterController(0.02);
    this.controller.enableAutostep(0.5, 0.2, false);
    this.controller.enableSnapToGround(0.3);
    this.controller.setMaxSlopeClimbAngle((45 * Math.PI) / 180);
    this.controller.setApplyImpulsesToDynamicBodies(false);
    this.facing = facing;
    this.figure.root.rotation.y = facing;
    this.syncFigure();
  }

  /** Move straight to a spot (through a door), standing still. */
  teleport(p: THREE.Vector3, facing: number) {
    const t = { x: p.x, y: p.y + HALF + RADIUS + 0.05, z: p.z };
    this.body.setTranslation(t, true);
    this.body.setNextKinematicTranslation(t);
    this.vel.set(0, 0, 0);
    this.vy = 0;
    this.speed = 0;
    this.airborne = false;
    this.grounded = true;
    this.facing = facing;
    this.syncFigure();
  }

  get position() {
    const t = this.body.translation();
    return new THREE.Vector3(t.x, t.y - HALF - RADIUS, t.z);
  }

  update(dt: number, input: Input, cameraYaw: number, reducedMotion: boolean) {
    // Camera-relative movement. cameraYaw is the direction the camera looks (radians about Y).
    const fwd = new THREE.Vector3(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const wish = new THREE.Vector3()
      .addScaledVector(fwd, input.move.y)
      .addScaledVector(right, input.move.x);
    const mag = Math.min(1, wish.length());
    const target = mag > 0.01 ? wish.normalize().multiplyScalar(mag * (input.sprint ? SPRINT : WALK)) : wish.set(0, 0, 0);
    const accel = mag > 0.01 ? 12 : 16;
    this.vel.lerp(target, Math.min(1, accel * dt));

    // Standing on someone or something sacred: no footing there, slide off sideways.
    const slide = this.offLimitsFooting();
    const footing = this.controller.computedGrounded() && !slide;
    this.sinceGround = footing ? 0 : this.sinceGround + dt;
    this.sinceJumpPress = input.jumpPressed ? 0 : this.sinceJumpPress + dt;
    if (this.sinceJumpPress < BUFFER && this.sinceGround < COYOTE && this.vy <= 0) {
      this.vy = JUMP_V;
      this.sinceGround = COYOTE;
      this.sinceJumpPress = BUFFER;
      this.airborne = true;
      this.peakY = this.body.translation().y;
      this.figure.jump();
      this.onJump?.();
    } else if (footing && this.vy <= 0) {
      this.vy = -1;
    } else {
      const g = this.vy > 0 ? (input.jumpHeld ? RISE_G : CUT_G) : FALL_G;
      this.vy = Math.max(-25, this.vy - g * dt);
    }
    if (slide) {
      this.vel.x += slide.x * 6 * dt;
      this.vel.z += slide.z * 6 * dt;
    }
    const desired = { x: this.vel.x * dt, y: this.vy * dt, z: this.vel.z * dt };
    this.controller.computeColliderMovement(this.collider, desired);
    const m = this.controller.computedMovement();
    const t = this.body.translation();
    this.body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });
    // Bumped the head on something: stop rising.
    if (this.vy > 0 && m.y < this.vy * dt * 0.5) this.vy = 0;

    this.grounded = this.controller.computedGrounded();
    if (this.airborne) {
      const y = t.y + m.y;
      this.peakY = Math.max(this.peakY, y);
      if (this.grounded && this.vy <= 0) {
        this.airborne = false;
        const impact = THREE.MathUtils.clamp((this.peakY - y) / 1.2, 0, 1);
        this.figure.land(impact);
        this.onLand?.(impact);
      }
    } else if (!this.grounded && this.sinceGround > 0.25) {
      // Walked off a ledge.
      this.airborne = true;
      this.peakY = t.y;
      this.figure.jump();
    }

    this.speed = Math.hypot(m.x, m.z) / Math.max(dt, 1e-4);
    if (this.vel.lengthSq() > 0.04) {
      const want = Math.atan2(this.vel.x, this.vel.z);
      let d = want - this.facing;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.facing += d * Math.min(1, dt * 12);
    }
    this.figure.animate(dt, this.speed, reducedMotion);
  }

  /**
   * If the ground underfoot is off limits (a monk, an altar, a statue), the horizontal
   * direction to slide off it. Rays straight down from the middle and edges of the feet.
   */
  private offLimitsFooting() {
    const { R, world, noStand } = this.physics;
    this.ray ??= new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    if (!noStand.size) return null;
    const t = this.body.translation();
    const foot = t.y - HALF - RADIUS + 0.05;
    for (const [dx, dz] of [[0, 0], [0.22, 0], [-0.22, 0], [0, 0.22], [0, -0.22]]) {
      this.ray.origin = { x: t.x + dx, y: foot, z: t.z + dz };
      const hit = world.castRay(this.ray, 0.25, true, undefined, undefined, this.collider);
      if (!hit || !noStand.has(hit.collider.handle)) continue;
      const c = hit.collider.translation();
      const out = new THREE.Vector3(t.x - c.x, 0, t.z - c.z);
      if (out.lengthSq() < 1e-4) out.set(Math.sin(this.facing), 0, Math.cos(this.facing));
      return out.normalize();
    }
    return null;
  }

  /** Call after the physics step so the mesh matches the body. */
  syncFigure() {
    const p = this.position;
    this.figure.root.position.copy(p);
    this.figure.root.rotation.y = this.facing;
  }

  /** Point in front of the player at chest height, for proximity checks. */
  get reachPoint() {
    const p = this.position;
    return p.add(new THREE.Vector3(Math.sin(this.facing) * 0.6, 1.1, Math.cos(this.facing) * 0.6));
  }
}
