import * as THREE from 'three';
import { prayerWheelTexture } from '../textures';
import { KORA_RADIUS, KORA_WIDTH, WHEEL_ANGLES, onKora } from '../layout';
import type { Physics } from '../physics';
import { gold, maroon, whitewash } from './environment';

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
    const drumGeo = new THREE.CylinderGeometry(R, R, H, 32, 1, true);
    const drumMat = new THREE.MeshStandardMaterial({ map: drumTexture, roughness: 0.4, metalness: 0.55 });
    const drum = new THREE.Group();
    const body = new THREE.Mesh(drumGeo, drumMat);
    const capGeo = new THREE.CylinderGeometry(R + 0.04, R + 0.04, 0.08, 32);
    const capTop = new THREE.Mesh(capGeo, gold());
    capTop.position.y = H / 2 + 0.04;
    const capBot = capTop.clone();
    capBot.position.y = -H / 2 - 0.04;
    // A small knob on the drum so motion reads clearly even when the text is far away.
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), maroon());
    knob.position.set(0, H / 2 + 0.1, R - 0.05);
    drum.add(body, capTop, capBot, knob);
    drum.position.y = 1.15;
    drum.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.castShadow = true) : null));
    this.drum = drum;

    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.1, 8), gold());
    axle.position.y = 1.15;

    // Whitewashed plinth, wooden posts, and a little gold-trimmed roof.
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.45, 1.2), whitewash());
    plinth.position.y = 0.22;
    const wood = new THREE.MeshStandardMaterial({ color: '#5a3622', roughness: 0.8 });
    const posts: THREE.Mesh[] = [];
    for (const [x, z] of [
      [-0.52, -0.52],
      [0.52, -0.52],
      [-0.52, 0.52],
      [0.52, 0.52],
    ]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.1, 0.1), wood);
      p.position.set(x, 1.4, z);
      posts.push(p);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.05, 0.55, 4), maroon());
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 2.72;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 1.5), gold());
    trim.position.y = 2.46;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), gold());
    finial.position.y = 3.05;
    this.group.add(plinth, ...posts, axle, drum, roof, trim, finial);
    this.group.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.castShadow = o.receiveShadow = true) : null));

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

