import * as THREE from 'three';

const MAX_SPEED = 9; // rad/s
const FRICTION = 0.45; // per second, exponential
const BRAKE = 6; // rad/s^2 when pushed the wrong way

/**
 * A prayer wheel that can only turn clockwise (seen from above).
 * `speed` is always >= 0 and means clockwise radians per second.
 * The drum is a node from a Blender model (wheel gallery or wheel chapel) whose local Y is
 * its axle and whose origin is at the bottom of the drum.
 */
export class PrayerWheel {
  speed = 0;
  angle = Math.random() * Math.PI * 2;
  totalTurns = 0;
  /** Angle on the kora, for monks who turn wheels as they pass. */
  koraAngle: number;
  private center: THREE.Vector3;
  private baseRot: number;

  /**
   * @param drum the spinning node
   * @param height drum height in meters
   * @param byPassers whether walkers on the kora can reach it (gallery wheels yes, chapel wheels no)
   */
  constructor(public drum: THREE.Object3D, height: number, public byPassers: boolean) {
    this.baseRot = drum.rotation.y;
    drum.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.castShadow = true) : null));
    drum.updateWorldMatrix(true, false);
    this.center = drum.localToWorld(new THREE.Vector3(0, height / 2, 0));
    this.koraAngle = Math.atan2(this.center.z, this.center.x);
  }

  /** The object to raycast for taps. */
  get group() {
    return this.drum;
  }

  /** Add clockwise momentum. Negative input brakes; it never reverses the wheel. */
  push(amount: number) {
    if (amount >= 0) this.speed = Math.min(MAX_SPEED, this.speed + amount);
    else this.speed = Math.max(0, this.speed + amount);
  }

  brake(dt: number) {
    this.speed = Math.max(0, this.speed - BRAKE * dt);
  }

  update(dt: number) {
    this.speed *= Math.exp(-FRICTION * dt);
    if (this.speed < 0.02) this.speed = 0;
    const d = this.speed * dt;
    this.angle += d;
    this.totalTurns += d / (Math.PI * 2);
    // Clockwise from above = decreasing rotation.y (the drum's parents only turn about Y).
    this.drum.rotation.y = this.baseRot - this.angle;
  }

  /** Center of the drum, capped at chest height for proximity checks. */
  get worldPosition() {
    const p = this.center.clone();
    p.y = Math.min(p.y, 1.4);
    return p;
  }
}

/** Screen-space direction that the front of a wheel moves when it turns clockwise. */
export function wheelScreenDirection(wheel: PrayerWheel, camera: THREE.Camera) {
  const c = wheel.worldPosition;
  const toCam = camera.position.clone().sub(c).setY(0).normalize();
  const front = c.clone().addScaledVector(toCam, 0.42);
  // Velocity of a point r on a body spinning clockwise from above: (-Y) x r.
  const v = new THREE.Vector3(0, -1, 0).cross(toCam).multiplyScalar(0.3);
  const a = front.clone().project(camera);
  const b = front.clone().add(v).project(camera);
  return new THREE.Vector2(b.x - a.x, -(b.y - a.y)).normalize(); // y flipped to screen pixels
}
