import * as THREE from 'three';
import { prayerWheelTexture } from '../textures';
import { KORA_RADIUS, KORA_WIDTH, WHEEL_ANGLES, onKora } from '../layout';
import type { Physics } from '../physics';
import { beamEnds } from './environment';
import { Batch, COLORS, FLAT_GOLD } from '../lowpoly';

const MAX_SPEED = 9; // rad/s
const FRICTION = 0.45; // per second, exponential
const BRAKE = 6; // rad/s^2 when pushed the wrong way

/**
 * A prayer wheel that can only turn clockwise (seen from above).
 * `speed` is always >= 0 and means clockwise radians per second.
 */
export class PrayerWheel {
  group = new THREE.Group();
  drum: THREE.Object3D;
  speed = 0;
  angle: number;
  totalTurns = 0;

  constructor(drumTexture: THREE.Texture, public koraAngle: number) {
    const R = 0.42;
    const H = 1.05;
    // 12-sided drum: the mantra panels read as facets.
    const drumMat = new THREE.MeshStandardMaterial({ map: drumTexture, roughness: 0.45, metalness: 0.5, flatShading: true });
    const drum = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 12, 1, true), drumMat);
    const gb = new Batch();
    gb.add(new THREE.CylinderGeometry(R + 0.05, R + 0.02, 0.1, 12), COLORS.gold, { at: new THREE.Vector3(0, H / 2 + 0.05, 0) });
    gb.add(new THREE.CylinderGeometry(R * 0.5, R + 0.05, 0.12, 12), COLORS.gold, { at: new THREE.Vector3(0, H / 2 + 0.16, 0) });
    gb.add(new THREE.CylinderGeometry(R + 0.02, R + 0.05, 0.1, 12), COLORS.gold, { at: new THREE.Vector3(0, -H / 2 - 0.05, 0) });
    // A small knob so the motion reads clearly from a distance.
    gb.add(new THREE.IcosahedronGeometry(0.06, 0), COLORS.maroon, { at: new THREE.Vector3(0, H / 2 + 0.12, R - 0.02) });
    const caps = gb.build(FLAT_GOLD);
    drum.add(body, caps);
    drum.position.y = 1.15;
    drum.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.castShadow = true) : null));
    this.drum = drum;

    const b = new Batch();
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    b.add(new THREE.CylinderGeometry(0.035, 0.035, 2.05, 5), COLORS.gold, { at: V(0, 1.2, 0) });
    b.add(new THREE.BoxGeometry(1.25, 0.25, 1.25), COLORS.stone, { at: V(0, 0.12, 0), vary: 0.08 });
    b.add(new THREE.BoxGeometry(1.1, 0.3, 1.1), COLORS.whitewash, { at: V(0, 0.4, 0), vary: 0.03 });
    for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
      b.add(new THREE.BoxGeometry(0.11, 2.05, 0.11), '#9b2b20', { at: V(x, 1.55, z), vary: 0.05 });
    }
    b.add(new THREE.BoxGeometry(1.3, 0.14, 1.3), COLORS.woodDark, { at: V(0, 2.6, 0) });
    beamEnds(b, 1.2, V(0, 2.72, 0.62), 0, 0.09);
    beamEnds(b, 1.2, V(0, 2.72, -0.62), 0, 0.09);
    beamEnds(b, 1.2, V(0.62, 2.72, 0), Math.PI / 2, 0.09);
    beamEnds(b, 1.2, V(-0.62, 2.72, 0), Math.PI / 2, 0.09);
    const frame = b.build();
    const finial = new Batch();
    finial.add(new THREE.ConeGeometry(1.16, 0.62, 4).rotateY(Math.PI / 4), COLORS.gold, { at: V(0, 3.12, 0) });
    finial.add(new THREE.IcosahedronGeometry(0.1, 0), COLORS.gold, { at: V(0, 3.52, 0) });
    this.group.add(frame, finial.build(FLAT_GOLD), drum);

    this.angle = Math.random() * Math.PI * 2;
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
    // Clockwise from above = decreasing rotation.y.
    this.drum.rotation.y = -this.angle;
  }

  get worldPosition() {
    return this.group.getWorldPosition(new THREE.Vector3()).setY(1.15);
  }
}

export function buildPrayerWheels(scene: THREE.Scene, physics: Physics) {
  const tex = prayerWheelTexture();
  const wheels: PrayerWheel[] = [];
  for (const t of WHEEL_ANGLES) {
    const w = new PrayerWheel(tex, t);
    // On the inner edge of the kora, so walkers keep the wheels on their right.
    const p = onKora(t, KORA_RADIUS - KORA_WIDTH / 2 - 0.4);
    w.group.position.copy(p);
    // Face the path: local +Z points outward from the center.
    const out = p.clone().setY(0).normalize();
    w.group.rotation.y = Math.atan2(out.x, out.z);
    scene.add(w.group);
    physics.box(new THREE.Vector3(p.x, 1.3, p.z), new THREE.Vector3(1.15, 2.6, 1.15), -t);
    wheels.push(w);
  }
  return wheels;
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

