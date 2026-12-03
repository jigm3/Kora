import * as THREE from 'three';
import type { Physics } from './physics';
import type RAPIER from '@dimforge/rapier3d-compat';

export class FollowCamera {
  yaw: number;
  pitch = 0.32;
  distance = 6;
  private target = new THREE.Vector3();
  private sinceLook = 10;
  private currentDist = 6;

  constructor(public camera: THREE.PerspectiveCamera, private physics: Physics, private exclude: RAPIER.Collider, yaw: number) {
    this.yaw = yaw;
  }

  orbit(dx: number, dy: number) {
    if (dx === 0 && dy === 0) return;
    this.yaw -= dx * 0.005;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.004, -0.15, 1.15);
    this.sinceLook = 0;
  }

  zoom(steps: number) {
    this.distance = THREE.MathUtils.clamp(this.distance + steps * 0.8, 2.5, 11);
  }

  update(dt: number, playerPos: THREE.Vector3, playerFacing: number, playerSpeed: number, snap = false) {
    this.sinceLook += dt;
    const focus = playerPos.clone().setY(playerPos.y + 1.55);
    if (snap) this.target.copy(focus);
    else this.target.lerp(focus, Math.min(1, dt * 10));

    // When walking and the visitor hasn't moved the camera recently, ease it behind the player.
    if (this.sinceLook > 1.6 && playerSpeed > 0.5) {
      const behind = playerFacing + Math.PI;
      let d = behind - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      // Only correct moderately so walking toward the camera doesn't spin it around.
      if (Math.abs(d) < 2.2) this.yaw += d * Math.min(1, dt * 0.9);
    }

    const dir = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch),
    );
    // Pull the camera in when a wall is between it and the player.
    let want = this.distance;
    const R = this.physics.R;
    const ray = new R.Ray(this.target, dir);
    const hit = this.physics.world.castRay(
      ray,
      this.distance + 0.3,
      true,
      undefined,
      undefined,
      this.exclude,
      undefined,
      (c) => !this.physics.cameraIgnore.has(c.handle),
    );
    if (hit) want = Math.max(0.8, hit.timeOfImpact - 0.3);
    this.currentDist = want < this.currentDist || snap ? want : THREE.MathUtils.lerp(this.currentDist, want, Math.min(1, dt * 3));

    this.camera.position.copy(this.target).addScaledVector(dir, this.currentDist);
    if (this.camera.position.y < 0.3) this.camera.position.y = 0.3;
    this.camera.lookAt(this.target);
  }
}
