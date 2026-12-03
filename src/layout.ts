// World layout and direction conventions.
//
// North = -Z, East = +X, South = +Z, West = -X. Y is up.
// A point on the kora at angle t is (R cos t, 0, R sin t). Seen from above with
// north at the top of the screen, increasing t moves East -> South -> West -> North,
// which is CLOCKWISE. So "clockwise around the center" means t increases.
//
// For spinning objects, rotation.y DEcreasing is clockwise seen from above
// (right-hand rule: positive rotation about +Y is counterclockwise from above).

import * as THREE from 'three';

export const WALL_RADIUS = 75;
export const KORA_RADIUS = 68;
export const KORA_WIDTH = 4.5;
/** Inner edge of the kora path (where wheels, mani stones and buildings stop). */
export const KORA_INNER = KORA_RADIUS - KORA_WIDTH / 2;

export const deg = (d: number) => (d * Math.PI) / 180;

export function onKora(t: number, r = KORA_RADIUS, y = 0) {
  return new THREE.Vector3(r * Math.cos(t), y, r * Math.sin(t));
}

/** Unit vector pointing in the clockwise direction of travel at angle t. */
export function clockwiseTangent(t: number) {
  return new THREE.Vector3(-Math.sin(t), 0, Math.cos(t));
}

// The slice: from the east gate clockwise to the butter lamp hall in the south.
export const SPAWN_ANGLE = deg(-8);
export const MANI_FROM = deg(6);
export const MANI_TO = deg(46);
/** Centers of the two prayer wheel galleries (8 wheels each) on the inner edge of the kora. */
export const WHEEL_GALLERIES = [deg(55.5), deg(67)];
export const LAMP_HALL = { x: 0, z: 57, width: 10, depth: 8, height: 4.6 };
