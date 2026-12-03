import * as THREE from 'three';
import { Batch, COLORS, FLAT, paint } from '../lowpoly';

/**
 * Public-domain paintings, if they have been added to src/art/ (see CREDITS.md). Picked up at
 * build time, so a missing painting never causes a failed request: it stays behind its curtain.
 */
const ART = import.meta.glob('../art/*.{jpg,jpeg,png,webp}', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
export const artUrl = (name: string) => Object.entries(ART).find(([k]) => k.includes(name))?.[1];

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A painted wooden signboard (front faces +Z), drawn with `paint` on parchment. */
export function board(w: number, h: number, paintFn: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const g = c.getContext('2d')!;
  g.fillStyle = '#7a2a22';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#efe2c0';
  g.fillRect(14, 14, c.width - 28, c.height - 28);
  paintFn(g, c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const group = new THREE.Group();
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.25, roughness: 0.9 }),
  );
  face.position.z = 0.035;
  const back = new THREE.Mesh(paint(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.06), COLORS.woodDark), FLAT);
  back.castShadow = true;
  group.add(back, face);
  return group;
}

/**
 * A framed painting (front faces +Z). Without the image file, a yellow silk curtain hangs
 * over it, the way thangkas are often kept covered.
 */
export function painting(url: string | undefined, w: number, h: number) {
  const g = new THREE.Group();
  const frame = new Batch();
  frame.add(new THREE.BoxGeometry(w + 0.3, h + 0.3, 0.08), COLORS.maroon, { vary: 0.04 });
  frame.add(new THREE.BoxGeometry(w + 0.5, 0.16, 0.16), COLORS.woodDark, { at: V(0, h / 2 + 0.25, 0.04) });
  g.add(frame.build());
  if (url) {
    const tex = new THREE.TextureLoader().load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    const art = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.2 }));
    art.position.z = 0.05;
    g.add(art);
  } else {
    // Gathered silk: a pleated surface in saffron with a red border.
    const silk = new THREE.PlaneGeometry(w, h + 0.1, 12, 1);
    const p = silk.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(Math.sin(p.getX(i) * 9)) * 0.06);
    const cloth = new Batch();
    cloth.add(silk, (c) => (Math.abs(c.x) > w / 2 - 0.12 ? COLORS.red : '#e0ad2a'), { vary: 0.08, at: V(0, -0.05, 0.06) });
    cloth.add(new THREE.BoxGeometry(w * 0.4, 0.5, 0.05), COLORS.blue, { at: V(0, h / 2 - 0.25, 0.12) });
    g.add(cloth.build());
  }
  g.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.castShadow = true) : null));
  return g;
}

