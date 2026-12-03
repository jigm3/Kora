import * as THREE from 'three';
import { applyMaterials, findNode, instanceModel, placeAt, spinner, type Models } from '../assets';
import { KORA_INNER, LAMP_HALL, MANI_FROM, MANI_TO, WALL_RADIUS, WHEEL_GALLERIES, deg, onKora } from '../layout';
import type { Physics } from '../physics';
import { Batch, COLORS, FLAT, jitter } from '../lowpoly';
import { prayerWheelTexture } from '../textures';
import { PrayerWheel } from './prayerWheels';

/** A circle that scattered trees, rocks and grass keep out of. */
export interface Obstacle {
  x: number;
  z: number;
  r: number;
}

export interface Monastery {
  wheels: PrayerWheel[];
  obstacles: Obstacle[];
}

/**
 * The monastery, laid out on Samye's mandala plan with the Blender-built pieces:
 * the central temple (Mount Meru) facing the east gate, a ring wall with a gate at each
 * cardinal point, halls to the north (medicine) and west (library), monks' residences,
 * four stupas around the temple, prayer wheel galleries and wheel chapels along the kora.
 *
 * Every model's front is its +X axis; `placeAt` turns that front toward an angle.
 */
export function buildMonastery(scene: THREE.Scene, physics: Physics, models: Models): Monastery {
  const obstacles: Obstacle[] = [];
  const wheels: PrayerWheel[] = [];
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  /** Collider for a box given in a model's local frame (x0..x1 along its front, z0..z1 across). */
  const collide = (m: THREE.Matrix4, front: number, x0: number, x1: number, z0: number, z1: number, h: number, y0 = 0) => {
    const c = V((x0 + x1) / 2, y0 + h / 2, (z0 + z1) / 2).applyMatrix4(m);
    physics.box(c, V(x1 - x0, h, z1 - z0), -front);
  };
  const at = (r: number, a: number) => onKora(a, r);

  // ---- Central temple, facing the east gate.
  const temple = placeAt(0, 0, 0);
  scene.add(instanceModel(models.temple.scene, [temple]));
  collide(temple, 0, -10.8, 11.6, -10.8, 10.8, 18);
  obstacles.push({ x: 1.5, z: 0, r: 16 });

  // A worn earth path from the east side of the kora to the temple steps.
  const path = new Batch();
  const from = 14.2;
  const to = KORA_INNER + 0.5;
  const strip = new THREE.PlaneGeometry(to - from, 3.6, Math.round((to - from) / 2), 2).rotateX(-Math.PI / 2);
  jitter(strip, new THREE.Vector3(0.25, 0, 0.12), 9);
  const dirt = new THREE.Color('#b3a77c');
  const worn = new THREE.Color('#c2b487');
  const tint = new THREE.Color();
  path.add(strip, (c) => tint.copy(dirt).lerp(worn, 1 - Math.min(1, Math.abs(c.z) / 1.6)), { vary: 0.05, at: V((from + to) / 2, 0.04, 0) });
  const pathMat = FLAT.clone();
  pathMat.polygonOffset = true;
  pathMat.polygonOffsetFactor = -2;
  const pathMesh = path.build(pathMat, false);
  pathMesh.receiveShadow = true;
  scene.add(pathMesh);

  // ---- Outer wall: straight segments around the ring, a gate at each cardinal point.
  const SLOTS = 48;
  const slot = (Math.PI * 2) / SLOTS;
  const chord = 2 * WALL_RADIUS * Math.sin(slot / 2);
  const wallMats: THREE.Matrix4[] = [];
  for (let i = 0; i < SLOTS; i++) {
    if (i % (SLOTS / 4) === 0) continue; // gate
    const t = i * slot;
    const p = at(WALL_RADIUS, t);
    // Kora side (+X) toward the center; stretch along the wall (Z) so neighbours overlap.
    wallMats.push(
      new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -(t + Math.PI)), V(1, 1, (chord / 10) * 1.05)),
    );
  }
  scene.add(instanceModel(models.wall_segment.scene, wallMats));
  physics.ring(WALL_RADIUS, 1.4, 4.4, 96);

  const gates = [0, 90, 180, 270].map((d) => placeAt(...xz(at(WALL_RADIUS, deg(d))), deg(d)));
  scene.add(instanceModel(models.gate.scene, gates));
  // The gate passages are closed in this slice: heavy maroon doors with gold studs.
  const door = new Batch();
  door.add(new THREE.BoxGeometry(0.22, 3.75, 3.4), COLORS.maroonLight, { at: V(0, 1.88, 0), vary: 0.04 });
  door.add(new THREE.BoxGeometry(0.26, 3.75, 0.07), '#2b1a12', { at: V(0, 1.88, 0) });
  for (const side of [-1, 1]) {
    for (let yy = 0; yy < 4; yy++) {
      for (const zz of [-1.2, -0.5, 0.5, 1.2]) door.add(new THREE.IcosahedronGeometry(0.055, 0), COLORS.gold, { at: V(side * 0.13, 0.7 + yy * 0.85, zz) });
    }
  }
  const doorMesh = door.build();
  const doorObj = new THREE.Group().add(doorMesh);
  scene.add(instanceModel(doorObj, gates));
  gates.forEach((g, i) => {
    const front = deg(i * 90);
    collide(g, front, -3.47, 3.47, -5.2, 5.2, 9);
    const p = new THREE.Vector3().setFromMatrixPosition(g);
    obstacles.push({ x: p.x, z: p.z, r: 8 });
  });

  // ---- Halls: medicine (north) and library (west), doors facing the kora. Furnished in milestone 3.
  const halls = [deg(-90), deg(180)].map((a) => {
    const p = at(56, a);
    const m = placeAt(p.x, p.z, a);
    collide(m, a, -4.9, 4.9, -6.4, 6.4, 6.5);
    collide(m, a, 4.9, 7.2, -2.3, 2.3, 0.45); // porch step
    obstacles.push({ x: p.x, z: p.z, r: 9 });
    return m;
  });
  scene.add(instanceModel(models.hall.scene, halls));

  // ---- Monks' residences.
  const residences = [deg(145), deg(228), deg(-45)].map((a) => {
    const p = at(55, a);
    const m = placeAt(p.x, p.z, a);
    collide(m, a, -3.8, 3.8, -5.3, 5.3, 6.8);
    obstacles.push({ x: p.x, z: p.z, r: 7.5 });
    return m;
  });
  scene.add(instanceModel(models.residence.scene, residences));

  // ---- Four stupas around the temple, as at Samye.
  const stupas = [45, 135, 225, 315].map((d) => {
    const p = at(31, deg(d));
    physics.cylinder(V(p.x, 4.5, p.z), 3.1, 9);
    obstacles.push({ x: p.x, z: p.z, r: 4.5 });
    return placeAt(p.x, p.z, deg(d));
  });
  scene.add(instanceModel(models.stupa.scene, stupas));

  // ---- Prayer wheels. Each drum gets the mantra band, then becomes an interactive wheel.
  const mantra = prayerWheelTexture();
  const bandMat = (repeat: number) => {
    const tex = mantra.clone();
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(repeat, 1);
    tex.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.5, flatShading: true });
  };
  const galleryBand = bandMat(1);
  const bigBand = bandMat(2);
  /**
   * Put the mantra band on a drum and return a spinner pivoting on its axle. The drum's own
   * node is moved and scaled by mesh quantization, so work from its world bounds.
   */
  const dress = (drum: THREE.Object3D, r: number, h: number, sides: number, mat: THREE.Material) => {
    drum.updateWorldMatrix(true, false);
    const box = new THREE.Box3().setFromObject(drum);
    const base = box.min.y + 0.12; // the axle sticks out 0.12 m below the drum
    const pivot = box.getCenter(new THREE.Vector3()).setY(base);
    const spin = spinner(drum, pivot);
    // A circumscribed open cylinder sits just outside the faceted drum's middle band.
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h * 0.74, sides, 1, true), mat);
    band.position.y = h * 0.5;
    band.castShadow = true;
    spin.add(band);
    return spin;
  };

  // Galleries: a straight run of 8 wheels on the inner edge of the kora, facing the path.
  for (const a of WHEEL_GALLERIES) {
    const g = models.wheel_gallery.scene.clone(true);
    applyMaterials(g);
    const p = at(KORA_INNER - 1.95, a);
    g.applyMatrix4(placeAt(p.x, p.z, a));
    scene.add(g);
    g.updateMatrixWorld(true);
    collide(g.matrix, a, -0.66, 1.1, -5.4, 5.4, 3.75);
    obstacles.push({ x: p.x, z: p.z, r: 6.5 });
    for (let i = 0; i < 8; i++) {
      const drum = dress(findNode(g, `wheel_${i}`)!, 0.425, 1.6, 10, galleryBand);
      wheels.push(new PrayerWheel(drum, 1.6, true));
    }
  }

  // Wheel chapels: one big wheel inside a small house with an open front on the kora.
  for (const a of [deg(-20), deg(118), deg(203), deg(252)]) {
    const g = models.wheel_house.scene.clone(true);
    applyMaterials(g);
    const p = at(KORA_INNER - 2.75, a);
    const m = placeAt(p.x, p.z, a);
    g.applyMatrix4(m);
    scene.add(g);
    g.updateMatrixWorld(true);
    collide(m, a, -2.6, 2.6, -2.6, 2.6, 0.4); // plinth (a step up)
    collide(m, a, -2.3, -1.85, -2.3, 2.3, 4.6, 0.4); // back wall
    collide(m, a, -2.3, 2.3, 1.85, 2.3, 4.6, 0.4); // sides
    collide(m, a, -2.3, 2.3, -2.3, -1.85, 4.6, 0.4);
    collide(m, a, 1.85, 2.3, 1.1, 2.3, 4.6, 0.4); // front pillars
    collide(m, a, 1.85, 2.3, -2.3, -1.1, 4.6, 0.4);
    physics.cylinder(V(p.x, 2, p.z), 1.08, 4);
    obstacles.push({ x: p.x, z: p.z, r: 4.5 });
    const drum = dress(findNode(g, 'wheel_big')!, 1.03, 2.6, 14, bigBand);
    wheels.push(new PrayerWheel(drum, 2.6, false));
  }

  // Keep scatter away from the lamp hall, its forecourt and the mani wall.
  obstacles.push({ x: LAMP_HALL.x, z: LAMP_HALL.z, r: 9 });
  for (let t = MANI_FROM; t <= MANI_TO; t += 0.03) {
    const p = at(KORA_INNER - 0.7, t);
    obstacles.push({ x: p.x, z: p.z, r: 1.6 });
  }
  return { wheels, obstacles };
}

function xz(p: THREE.Vector3): [number, number] {
  return [p.x, p.z];
}
