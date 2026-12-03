import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { Figure } from './characters';
import type { Input } from './input';
import type { Physics } from './physics';

const WALK = 3.2;
const SPRINT = 6.2;
const HALF = 0.55;
const RADIUS = 0.3;

export class Player {
  figure = new Figure('jigme');
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  private controller: RAPIER.KinematicCharacterController;
  private vel = new THREE.Vector3();
  private vy = 0;
  facing = 0;
  speed = 0;

  constructor(physics: Physics, spawn: THREE.Vector3, facing: number) {
    const R = physics.R;
    this.body = physics.world.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y + HALF + RADIUS + 0.05, spawn.z),
    );
    this.collider = physics.world.createCollider(R.ColliderDesc.capsule(HALF, RADIUS), this.body);
    this.controller = physics.world.createCharacterController(0.02);
    this.controller.enableAutostep(0.35, 0.2, false);
    this.controller.enableSnapToGround(0.3);
    this.controller.setMaxSlopeClimbAngle((45 * Math.PI) / 180);
    this.controller.setApplyImpulsesToDynamicBodies(false);
    this.facing = facing;
    this.figure.root.rotation.y = facing;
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

    this.vy = this.controller.computedGrounded() ? -1 : this.vy - 9.81 * dt;
    const desired = { x: this.vel.x * dt, y: this.vy * dt, z: this.vel.z * dt };
    this.controller.computeColliderMovement(this.collider, desired);
    const m = this.controller.computedMovement();
    const t = this.body.translation();
    this.body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });

    this.speed = Math.hypot(m.x, m.z) / Math.max(dt, 1e-4);
    if (this.vel.lengthSq() > 0.04) {
      const want = Math.atan2(this.vel.x, this.vel.z);
      let d = want - this.facing;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.facing += d * Math.min(1, dt * 12);
    }
    this.figure.animate(dt, this.speed, reducedMotion);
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
