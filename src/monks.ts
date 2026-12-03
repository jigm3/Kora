import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { Figure, type Kind } from './characters';
import { KORA_INNER, clockwiseTangent, onKora } from './layout';
import type { Physics } from './physics';
import type { PrayerWheel } from './world/prayerWheels';

const PACE = 0.95; // m/s, an unhurried walk

/**
 * A monk who walks the kora clockwise (t increasing) and turns each prayer wheel he passes.
 * His body is kinematic: visitors can't push him over or knock him aside.
 * If someone stands in his way he waits, then steps around them on the outer side.
 */
export class Monk {
  figure: Figure;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  private lane = 0;
  private blockedFor = 0;
  private speed = 0;

  constructor(physics: Physics, public t: number, private laneBase = KORA_INNER + 0.6, kind: Kind = 'monk') {
    this.figure = new Figure(kind);
    const R = physics.R;
    const p = onKora(t, laneBase);
    this.body = physics.world.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x, 0.9, p.z),
    );
    this.collider = physics.world.createCollider(R.ColliderDesc.capsule(0.5, 0.32), this.body);
    physics.noStand.add(this.collider.handle);
  }

  /** `animate` false skips the skeleton (far away or off screen); the monk still walks on. */
  update(dt: number, player: THREE.Vector3, wheels: PrayerWheel[], reducedMotion: boolean, animate = true) {
    const r = this.laneBase + this.lane;
    const here = onKora(this.t, r);
    const tangent = clockwiseTangent(this.t);

    // Is the visitor standing just ahead on our line?
    const toPlayer = player.clone().setY(0).sub(here);
    const ahead = toPlayer.dot(tangent);
    const lateral = toPlayer.clone().addScaledVector(tangent, -ahead).length();
    const blocked = ahead > 0 && ahead < 1.5 && lateral < 0.75;
    this.blockedFor = blocked ? this.blockedFor + dt : Math.max(0, this.blockedFor - dt * 0.5);
    const wantLane = this.blockedFor > 0.8 ? 1.3 : 0;
    this.lane += (wantLane - this.lane) * Math.min(1, dt * 1.2);

    // Slow down and reach out while passing a prayer wheel.
    let reach = 0;
    for (const w of wheels) {
      if (!w.byPassers) continue;
      const d = Math.abs(w.koraAngle - wrap(this.t));
      if (d < 0.012 && this.lane < 0.4) {
        reach = Math.max(reach, 1 - d / 0.012);
        w.push(4.5 * dt * reach);
      }
    }
    this.figure.reach += (reach - this.figure.reach) * Math.min(1, dt * 6);

    const target = blocked ? 0 : PACE * (1 - reach * 0.45);
    this.speed += (target - this.speed) * Math.min(1, dt * 3);
    this.t += (this.speed * dt) / r;

    const p = onKora(this.t, this.laneBase + this.lane);
    this.body.setNextKinematicTranslation({ x: p.x, y: 0.9, z: p.z });
    this.figure.root.position.set(p.x, 0, p.z);
    const face = clockwiseTangent(this.t);
    this.figure.root.rotation.y = Math.atan2(face.x, face.z);
    if (animate) this.figure.animate(dt, this.speed, reducedMotion);
  }
}

function wrap(t: number) {
  const twoPi = Math.PI * 2;
  let a = t % twoPi;
  if (a > Math.PI) a -= twoPi;
  if (a < -Math.PI) a += twoPi;
  return a;
}
