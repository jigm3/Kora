import type * as THREE from 'three';
import type { Panel } from './content';
import type { Sound } from './audio';
import type { PrayerWheel } from './world/prayerWheels';

/** Something the visitor can walk up to and use (E, Enter, or the touch button). */
export interface Target {
  kind: 'wheel' | 'lamp' | 'mani' | 'screen' | 'place';
  pos: THREE.Vector3;
  range: number;
  label: () => string;
  /** Short text for the touch action button. */
  button?: () => string;
  /** The "About" panel (I key / i button). */
  info?: Panel;
  act: () => void;
  hold?: (dt: number) => void;
  wheel?: PrayerWheel;
}

/** What places need from the app. */
export interface PlaceCtx {
  openPanel(p: Panel): void;
  toast(text: string, ms?: number): void;
  /** Mark something found on the mala; true the first time. */
  discover(key: string): boolean;
  sound: Sound;
  /** Walk in through a door; come back out at `back`, facing `facing`. */
  enter(room: 'temple' | 'medicine' | 'library', back: THREE.Vector3, facing: number): void;
}
