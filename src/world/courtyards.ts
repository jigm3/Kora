import * as THREE from 'three';
import { applyMaterials, findNode, type Models } from '../assets';
import { Batch, COLORS } from '../lowpoly';
import type { Physics } from '../physics';
import type { Obstacle } from './monastery';

/** Where a figure stands or sits, and which way it faces (radians about Y; 0 faces +Z). */
export interface Spot {
  pos: THREE.Vector3;
  yaw: number;
}

export interface Courtyards {
  classroom: { center: THREE.Vector3; teacher: Spot; novices: Spot[] };
  debate: { center: THREE.Vector3; pairs: { defender: Spot; questioner: Spot }[] };
  chase: { tree: THREE.Vector3; radius: number };
  dog: { novice: Spot; dog: Spot };
  greeter: Spot;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Yaw that turns a figure (front +Z) to face from `a` toward `b`. */
export const yawTo = (a: THREE.Vector3, b: THREE.Vector3) => Math.atan2(b.x - a.x, b.z - a.z);

/** Seated pose: the hips sit about this far behind the figure's origin, per meter of figure scale. */
const SEAT_BACK = 0.3;

/**
 * The open-air places between the east gate and the temple, either side of the earth path:
 * the novice classroom to the north (mentoring) and the debate courtyard to the south
 * (community), a tree the novices chase each other around, and the temple dog's spot.
 * Builds the furniture and colliders, registers scatter obstacles, and returns where people go.
 */
export function buildCourtyards(scene: THREE.Scene, physics: Physics, models: Models, obstacles: Obstacle[]): Courtyards {
  const b = new Batch();
  const solid = (c: THREE.Vector3, size: THREE.Vector3, rotY = 0, noStand = false) => {
    const body = physics.box(c, size, rotY);
    if (noStand) physics.noStand.add(body.collider(0).handle);
  };
  /** A person who stays put: you can't walk through them or stand on them. */
  const person = (p: THREE.Vector3, h: number, r = 0.3) => {
    const body = physics.cylinder(V(p.x, p.y + h / 2, p.z), r, h);
    physics.noStand.add(body.collider(0).handle);
    physics.cameraIgnore.add(body.collider(0).handle);
  };

  // ---- Novice classroom: two rows of three on low benches with desks, the teacher facing them.
  const cls = V(40, 0, -15);
  const NOVICE = 0.7;
  const teacher: Spot = { pos: V(cls.x, 0, cls.z - 4), yaw: 0 };
  person(teacher.pos, 1.7);
  const novices: Spot[] = [];
  for (const rz of [-1.2, 0.5]) {
    const z = cls.z + rz;
    // Facing north (-Z), toward the teacher; the bench sits behind them, the desk in front.
    const benchZ = z + SEAT_BACK * NOVICE;
    const seat = 0.3;
    b.add(new THREE.BoxGeometry(4.6, 0.1, 0.42), COLORS.maroonLight, { at: V(cls.x, seat - 0.05, benchZ) }); // cushion
    b.add(new THREE.BoxGeometry(4.5, seat - 0.1, 0.36), COLORS.wood, { at: V(cls.x, (seat - 0.1) / 2, benchZ) });
    const deskZ = z - 0.5;
    b.add(new THREE.BoxGeometry(4.6, 0.07, 0.42), COLORS.woodDark, { at: V(cls.x, 0.5, deskZ) });
    for (const dx of [-2.1, 0, 2.1]) b.add(new THREE.BoxGeometry(0.08, 0.47, 0.3), COLORS.wood, { at: V(cls.x + dx, 0.235, deskZ) });
    for (const dx of [-1.5, 0, 1.5]) {
      // A pecha (loose-leaf text) on the desk in front of each student.
      b.add(new THREE.BoxGeometry(0.5, 0.025, 0.14), '#efe2c0', { at: V(cls.x + dx, 0.55, deskZ), seed: 3 });
      b.add(new THREE.BoxGeometry(0.2, 0.03, 0.15), COLORS.red, { at: V(cls.x + dx + 0.28, 0.55, deskZ) });
      const p = V(cls.x + dx, 0, z);
      novices.push({ pos: p, yaw: Math.PI });
      person(V(p.x, 0, p.z + 0.05), 1.1, 0.28);
    }
    solid(V(cls.x, 0.27, deskZ), V(4.6, 0.54, 0.42));
    solid(V(cls.x, seat / 2, benchZ), V(4.6, seat, 0.42));
  }
  obstacles.push({ x: cls.x, z: cls.z - 1, r: 6.5 });

  // A shade tree behind the teacher.
  addTree(scene, models, 'tree_round_1', V(cls.x - 1, 0, cls.z - 7.5), 7.5, 0.4);
  physics.cylinder(V(cls.x - 1, 1.5, cls.z - 7.5), 0.45, 3);

  // ---- Debate courtyard: a low stone platform; each pair has a seated defender and a
  // standing questioner who claps to press each point.
  const deb = V(40, 0, 15);
  const plat = 0.14;
  b.add(new THREE.BoxGeometry(10, plat, 8, 5, 1, 4), (c) => ((Math.round(c.x) + Math.round(c.z)) % 2 ? '#b3aa93' : '#a39a84'), {
    at: V(deb.x, plat / 2, deb.z),
    vary: 0.08,
  });
  solid(V(deb.x, plat / 2, deb.z), V(10, plat, 8));
  const pairs: Courtyards['debate']['pairs'] = [];
  for (const [dx, dz, dir] of [
    [-1.8, -0.8, 1],
    [1.8, 1.6, -1],
  ] as const) {
    const d = V(deb.x + dx, plat, deb.z + dz);
    const q = V(d.x + dir * 1.45, plat, d.z);
    const defender: Spot = { pos: d, yaw: yawTo(d, q) };
    const questioner: Spot = { pos: q, yaw: yawTo(q, d) };
    // Cushion on a low block, under the defender's hips (behind his origin).
    const back = V(-Math.sin(defender.yaw), 0, -Math.cos(defender.yaw)).multiplyScalar(SEAT_BACK * 0.92);
    const seat = d.clone().add(back);
    b.add(new THREE.BoxGeometry(0.55, 0.3, 0.55), COLORS.stoneDark, { at: V(seat.x, plat + 0.15, seat.z) });
    b.add(new THREE.BoxGeometry(0.6, 0.1, 0.6), COLORS.maroonLight, { at: V(seat.x, plat + 0.35, seat.z) });
    person(seat, 1.2, 0.35);
    person(q, 1.7);
    pairs.push({ defender, questioner });
  }
  obstacles.push({ x: deb.x, z: deb.z, r: 7 });

  // ---- The tree the novices chase each other around, between the path and the debate yard.
  const tree = V(28, 0, 8.5);
  addTree(scene, models, 'juniper_2', tree, 6.5, 0.2);
  physics.cylinder(V(tree.x, 1.5, tree.z), 0.5, 3);
  obstacles.push({ x: tree.x, z: tree.z, r: 4 });

  // ---- The temple dog, being fed by a kneeling novice.
  const nov = V(51, 0, -6.6);
  const dogPos = V(51, 0, -7.4);
  b.add(new THREE.CylinderGeometry(0.13, 0.11, 0.07, 9), COLORS.gold, { at: V(51.25, 0.035, -7.2) }); // bowl
  person(nov, 1.0, 0.3);
  obstacles.push({ x: 51, z: -7, r: 2 });

  // ---- The elder who greets visitors, just inside the east gate beside the path.
  const greeter: Spot = { pos: V(63.6, 0, -2.6), yaw: 0 };
  greeter.yaw = yawTo(greeter.pos, V(67.3, 0, -9.5)); // toward where visitors arrive
  person(greeter.pos, 1.7);
  obstacles.push({ x: greeter.pos.x, z: greeter.pos.z, r: 1.5 });

  scene.add(b.build());
  return {
    classroom: { center: cls, teacher, novices },
    debate: { center: deb, pairs },
    chase: { tree, radius: 2.6 },
    dog: { novice: { pos: nov, yaw: yawTo(nov, dogPos) }, dog: { pos: dogPos, yaw: yawTo(dogPos, nov) } },
    greeter,
  };
}

/** One tree from the nature pack at a given height. */
function addTree(scene: THREE.Scene, models: Models, name: string, at: THREE.Vector3, height: number, turn: number) {
  const src = findNode(models.nature.scene, name)!;
  const holder = new THREE.Group().add(src.clone(true));
  applyMaterials(holder);
  const size = new THREE.Box3().setFromObject(holder).getSize(V(0, 0, 0));
  holder.scale.setScalar(height / size.y);
  holder.position.copy(at).setY(-0.05);
  holder.rotation.y = turn;
  scene.add(holder);
}
