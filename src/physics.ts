import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';

export type Rapier = typeof RAPIER;

export class Physics {
  world!: RAPIER.World;
  R!: Rapier;
  /** Colliders the camera ray ignores (people walking around). */
  cameraIgnore = new Set<number>();
  /** Colliders nobody may stand on (monks, altars, statues): the player slides off them. */
  noStand = new Set<number>();

  async init() {
    await RAPIER.init();
    this.R = RAPIER;
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  }

  /** Static box collider. Size is full extents; rotation about Y only. */
  box(pos: THREE.Vector3, size: THREE.Vector3, rotY = 0) {
    const R = this.R;
    const body = this.world.createRigidBody(
      R.RigidBodyDesc.fixed()
        .setTranslation(pos.x, pos.y, pos.z)
        .setRotation(quatY(rotY)),
    );
    this.world.createCollider(R.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2), body);
    return body;
  }

  cylinder(pos: THREE.Vector3, radius: number, height: number) {
    const R = this.R;
    const body = this.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(pos.x, pos.y, pos.z));
    this.world.createCollider(R.ColliderDesc.cylinder(height / 2, radius), body);
    return body;
  }

  /** A ring of boxes approximating a circular wall. */
  ring(radius: number, thickness: number, height: number, segments: number, skip?: (t: number) => boolean) {
    const seg = ((2 * Math.PI * radius) / segments) * 1.05;
    for (let i = 0; i < segments; i++) {
      const t = (i / segments) * Math.PI * 2;
      if (skip?.(t)) continue;
      this.box(
        new THREE.Vector3(Math.cos(t) * radius, height / 2, Math.sin(t) * radius),
        new THREE.Vector3(thickness, height, seg),
        -t,
      );
    }
  }
}

export function quatY(a: number) {
  return { x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) };
}
