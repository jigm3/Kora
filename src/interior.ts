import * as THREE from 'three';
import type { Target } from './interactions';
import type { Physics } from './physics';
import type { Player } from './player';
import type { FollowCamera } from './followCamera';
import type { PostFX } from './postfx';
import type { Sound } from './audio';
import type { Room, RoomCtx } from './rooms/kit';

export type RoomName = 'temple' | 'medicine' | 'library';

/** Where each interior is built: far from the monastery, at ground level (so the fog behaves). */
const ORIGINS: Record<RoomName, THREE.Vector3> = {
  temple: new THREE.Vector3(0, 0, 1000),
  medicine: new THREE.Vector3(300, 0, 1000),
  library: new THREE.Vector3(-300, 0, 1000),
};

const NAMES: Record<RoomName, string> = { temple: 'the temple', medicine: 'the medicine hall', library: 'the library' };

/** Each room's code is loaded only when the visitor first walks in. */
const LOADERS: Record<RoomName, () => Promise<(o: THREE.Vector3, p: Physics, c: RoomCtx & { summary(): string }) => Room>> = {
  temple: () => import('./rooms/temple').then((m) => m.buildTemple),
  medicine: () => import('./rooms/medicine').then((m) => m.buildMedicine),
  library: () => import('./rooms/library').then((m) => m.buildLibrary),
};

export interface InteriorDeps {
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  fx: PostFX;
  outdoors: THREE.Scene;
  physics: Physics;
  player: Player;
  follow: FollowCamera;
  sound: Sound;
  fade: HTMLElement;
  ctx: RoomCtx & { summary(): string };
  /** Called with true while the screen is dark, to pause or resume input. */
  busy(on: boolean): void;
}

/**
 * Doors into interiors. Each is its own scene, lit and fogged on its own, with colliders in the
 * same physics world far from the monastery. Walking in fades out, moves Jigme into the room
 * and fades back in; the way out leads back to the porch.
 */
export class Interiors {
  active: Room | null = null;
  activeName: RoomName | null = null;
  private rooms = new Map<RoomName, Promise<Room>>();
  private visited = new Set<RoomName>();
  private back = { pos: new THREE.Vector3(), facing: 0 };
  private exitTarget: Target;
  private moving = false;

  constructor(private d: InteriorDeps) {
    this.exitTarget = {
      kind: 'place',
      pos: new THREE.Vector3(),
      range: 2.6,
      label: () => `Leave ${this.activeName ? NAMES[this.activeName] : ''}`,
      button: () => 'Leave',
      act: () => void this.leave(),
    };
  }

  get inside() {
    return this.active !== null;
  }

  /** The current room's things to use, plus the way out. */
  get targets(): Target[] {
    return this.active ? [...this.active.targets, this.exitTarget] : [];
  }

  scenes() {
    return [...this.rooms.values()];
  }

  /** Start fetching a room's code before the visitor reaches the door. */
  preload(name: RoomName) {
    void this.load(name);
  }

  private load(name: RoomName) {
    let r = this.rooms.get(name);
    if (!r) {
      r = LOADERS[name]().then((build) => build(ORIGINS[name], this.d.physics, this.d.ctx));
      this.rooms.set(name, r);
    }
    return r;
  }

  /** Go in through a door; `back` is where (and which way) to come out. */
  async enter(name: RoomName, back: THREE.Vector3, backFacing: number) {
    if (this.moving || this.active) return;
    this.moving = true;
    this.d.busy(true);
    this.back.pos.copy(back);
    this.back.facing = backFacing;
    const loading = this.load(name);
    await this.fadeTo(1);
    let room: Room;
    try {
      room = await loading;
    } catch (e) {
      console.error(e);
      this.rooms.delete(name);
      await this.fadeTo(0);
      this.d.busy(false);
      this.moving = false;
      this.d.ctx.toast(`Sorry, ${NAMES[name]} could not open.`);
      return;
    }
    const { renderer, camera, fx, player, follow, sound } = this.d;
    this.active = room;
    this.activeName = name;
    this.exitTarget.pos.copy(room.exit);
    room.scene.add(player.figure.root);
    player.teleport(room.spawn, room.facing);
    this.d.physics.world.step();
    fx.setScene(room.scene);
    follow.yaw = room.facing + Math.PI;
    follow.update(0.016, player.position, player.facing, 0, true);
    renderer.compile(room.scene, camera);
    sound.setIndoors(true, room.chant);
    const first = !this.visited.has(name);
    this.visited.add(name);
    room.update(0.016, 0, player.position, false);
    await this.fadeTo(0);
    this.d.busy(false);
    this.moving = false;
    room.onEnter?.(first);
  }

  async leave() {
    if (this.moving || !this.active) return;
    this.moving = true;
    this.d.busy(true);
    await this.fadeTo(1);
    const { fx, player, follow, sound, outdoors } = this.d;
    this.active = null;
    this.activeName = null;
    outdoors.add(player.figure.root);
    player.teleport(this.back.pos, this.back.facing);
    this.d.physics.world.step();
    fx.setScene(outdoors);
    follow.yaw = this.back.facing + Math.PI;
    follow.update(0.016, player.position, player.facing, 0, true);
    sound.setIndoors(false);
    await this.fadeTo(0);
    this.d.busy(false);
    this.moving = false;
  }

  update(dt: number, now: number, reduced: boolean) {
    this.active?.update(dt, now, this.d.player.position, reduced);
  }

  private fadeTo(v: 0 | 1) {
    const el = this.d.fade;
    el.hidden = false;
    return new Promise<void>((done) => {
      requestAnimationFrame(() => {
        el.classList.toggle('dark', v === 1);
        window.setTimeout(() => {
          if (v === 0) el.hidden = true;
          done();
        }, 520);
      });
    });
  }
}
