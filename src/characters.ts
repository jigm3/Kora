import * as THREE from 'three';

/** A simple low-poly figure with procedural walk animation. Placeholder until real avatar art. */
export class Figure {
  root = new THREE.Group();
  private body = new THREE.Group();
  private legL = new THREE.Group();
  private legR = new THREE.Group();
  private armL = new THREE.Group();
  private armR = new THREE.Group();
  private head = new THREE.Group();
  private phase = 0;
  private walkBlend = 0;
  /** Extra pose for the right arm (e.g. reaching to turn a wheel), 0..1. */
  reach = 0;

  constructor(kind: 'jigme' | 'monk' | 'novice') {
    const mat = (c: string, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
    const skin = mat('#b98a64', 0.7);
    const s = kind === 'novice' ? 0.82 : 1;

    const limb = (len: number, r: number, m: THREE.Material) => {
      const g = new THREE.CapsuleGeometry(r, len - 2 * r, 4, 8);
      g.translate(0, -len / 2, 0);
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = true;
      return mesh;
    };

    const hipY = 0.92;
    this.body.position.y = hipY;
    this.root.add(this.body);

    if (kind === 'jigme') {
      const jacket = mat('#2c3e5c');
      const pants = mat('#4a4b52');
      const shoe = mat('#2a2420');
      const hair = mat('#1b1512', 0.9);
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.36, 4, 10), jacket);
      torso.scale.set(1.15, 1, 0.75);
      torso.position.y = 0.34;
      torso.castShadow = true;
      this.body.add(torso);
      for (const [leg, x] of [
        [this.legL, -0.1],
        [this.legR, 0.1],
      ] as const) {
        leg.position.set(x, 0.04, 0);
        leg.add(limb(0.86, 0.075, pants));
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.24), shoe);
        foot.position.set(0, -0.86, 0.05);
        foot.castShadow = true;
        leg.add(foot);
        this.body.add(leg);
      }
      for (const [arm, x] of [
        [this.armL, -0.27],
        [this.armR, 0.27],
      ] as const) {
        arm.position.set(x, 0.58, 0);
        arm.add(limb(0.62, 0.06, jacket));
        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), skin);
        hand.position.y = -0.62;
        arm.add(hand);
        this.body.add(arm);
      }
      this.head.position.y = 0.82;
      const face = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), skin);
      face.scale.set(0.95, 1.08, 1);
      const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.138, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hair);
      hairCap.position.set(0, 0.025, -0.01);
      hairCap.rotation.x = -0.25;
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8), skin);
      neck.position.y = -0.14;
      face.castShadow = true;
      this.head.add(face, hairCap, neck);
      this.body.add(this.head);
    } else {
      // Monastic robes: maroon lower robe (shamthab), yellow-trimmed sleeveless shirt (dhonka),
      // maroon shawl (zen) over the left shoulder.
      const robe = mat('#6e1f18', 0.95);
      const shirt = mat('#c9962e', 0.8);
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 0.92, 12, 1), robe);
      skirt.position.y = -0.42;
      skirt.castShadow = true;
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.34, 4, 10), shirt);
      torso.scale.set(1.12, 1, 0.75);
      torso.position.y = 0.34;
      torso.castShadow = true;
      const shawl = new THREE.Mesh(new THREE.CapsuleGeometry(0.215, 0.3, 4, 10), robe);
      shawl.scale.set(1.15, 1, 0.82);
      shawl.position.set(-0.03, 0.32, 0);
      shawl.rotation.z = -0.35;
      shawl.castShadow = true;
      this.body.add(skirt, torso, shawl);
      // Legs are hidden by the robe; small feet peek out.
      const shoe = mat('#3a2418');
      for (const [leg, x] of [
        [this.legL, -0.09],
        [this.legR, 0.09],
      ] as const) {
        leg.position.set(x, 0.0, 0);
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.22), shoe);
        foot.position.set(0, -0.885, 0.06);
        leg.add(foot);
        this.body.add(leg);
      }
      // Left arm under the shawl, right arm bare (skin) from the shoulder.
      this.armL.position.set(-0.26, 0.56, 0);
      this.armL.add(limb(0.6, 0.075, robe));
      this.armR.position.set(0.26, 0.56, 0);
      this.armR.add(limb(0.6, 0.055, skin));
      const handL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), skin);
      handL.position.y = -0.62;
      const handR = handL.clone();
      this.armL.add(handL);
      this.armR.add(handR);
      this.body.add(this.armL, this.armR);
      this.head.position.y = 0.8;
      const face = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12), skin);
      face.scale.set(0.95, 1.08, 1);
      face.castShadow = true;
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8), skin);
      neck.position.y = -0.14;
      this.head.add(face, neck);
      this.body.add(this.head);
    }
    this.root.scale.setScalar(s);
  }

  /** speed in m/s; dt in s. */
  animate(dt: number, speed: number, reducedMotion: boolean) {
    const moving = speed > 0.1 ? 1 : 0;
    this.walkBlend += (moving - this.walkBlend) * Math.min(1, dt * 8);
    this.phase += dt * (3.2 + speed * 1.6);
    const sw = Math.sin(this.phase) * this.walkBlend;
    const amp = Math.min(0.7, 0.25 + speed * 0.09);
    this.legL.rotation.x = sw * amp;
    this.legR.rotation.x = -sw * amp;
    this.armL.rotation.x = -sw * amp * 0.8;
    this.armR.rotation.x = sw * amp * 0.8 * (1 - this.reach) - this.reach * 1.1;
    this.armR.rotation.z = this.reach * 0.25;
    const bob = reducedMotion ? 0 : Math.abs(Math.cos(this.phase)) * 0.035 * this.walkBlend;
    this.body.position.y = 0.92 + bob;
    // Gentle breathing when idle.
    this.body.rotation.x = (1 - this.walkBlend) * Math.sin(this.phase * 0.25) * 0.01;
  }
}
