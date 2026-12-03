import * as THREE from 'three';
import { MANTRA_TIBETAN } from './content';

export const PALETTE = {
  maroon: '#5e1914',
  gold: '#c9962e',
  whitewash: '#f4efe6',
  sky: '#cfe0ee',
  flagBlue: '#2b5ea8',
  flagWhite: '#f6f3ea',
  flagRed: '#b8322a',
  flagGreen: '#2f8a4e',
  flagYellow: '#e3b92b',
};

export const TIBETAN_FONT = '"Noto Serif Tibetan", serif';

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Fill a rectangle with the mantra, fitted to the given height. */
function drawMantra(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  let size = h * 0.62;
  ctx.font = `600 ${size}px ${TIBETAN_FONT}`;
  const m = ctx.measureText(MANTRA_TIBETAN).width;
  if (m > w * 0.92) {
    size *= (w * 0.92) / m;
    ctx.font = `600 ${size}px ${TIBETAN_FONT}`;
  }
  ctx.fillText(MANTRA_TIBETAN, x + w / 2, y + h * 0.55);
  ctx.restore();
}

/** Prayer wheel drum: gold body, maroon bands, the mantra in raised gold on maroon. */
export function prayerWheelTexture() {
  return canvasTexture(1024, 256, (ctx) => {
    const W = 1024;
    const H = 256;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#a87a22');
    g.addColorStop(0.5, '#e0b24a');
    g.addColorStop(1, '#a87a22');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Bands
    ctx.fillStyle = PALETTE.maroon;
    ctx.fillRect(0, 18, W, 18);
    ctx.fillRect(0, H - 36, W, 18);
    // Lotus-petal border dots
    ctx.fillStyle = '#f3d27a';
    for (let x = 8; x < W; x += 24) {
      ctx.beginPath();
      ctx.arc(x, 8, 4, 0, Math.PI * 2);
      ctx.arc(x, H - 8, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Mantra panel, repeated twice around the drum
    ctx.fillStyle = '#7a221b';
    ctx.fillRect(0, 48, W, H - 96);
    drawMantra(ctx, 0, 48, W / 2, H - 96, '#f1c75b');
    drawMantra(ctx, W / 2, 48, W / 2, H - 96, '#f1c75b');
  });
}

const MANI_PAINT = ['#f1ede2', '#d9483b', '#3a7bd5', '#e9c13b', '#3c9a5f'];

/** A carved mani stone face. Carvings are often painted; colors vary stone to stone. */
export function maniStoneTexture(variant: number) {
  return canvasTexture(512, 160, (ctx) => {
    ctx.fillStyle = '#8b8577';
    ctx.fillRect(0, 0, 512, 160);
    // Speckle
    for (let i = 0; i < 900; i++) {
      const v = 110 + Math.floor(Math.random() * 60);
      ctx.fillStyle = `rgba(${v},${v - 4},${v - 12},0.5)`;
      ctx.fillRect(Math.random() * 512, Math.random() * 160, 2, 2);
    }
    // Carved shadow, then paint
    drawMantra(ctx, 2, 4, 512, 152, 'rgba(40,36,30,0.75)');
    drawMantra(ctx, 0, 0, 512, 152, MANI_PAINT[variant % MANI_PAINT.length]);
  });
}

/** Soft radial sprite used for flame glow and incense smoke. */
export function radialSprite(inner: string, outer: string) {
  return canvasTexture(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
}

/** Painted frieze band for the top of whitewashed walls (penbey, the maroon brushwood band). */
export function friezeTexture() {
  const t = canvasTexture(256, 64, (ctx) => {
    ctx.fillStyle = PALETTE.maroon;
    ctx.fillRect(0, 0, 256, 64);
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = Math.random() < 0.5 ? 'rgba(40,8,6,0.35)' : 'rgba(130,48,40,0.3)';
      ctx.fillRect(Math.random() * 256, Math.random() * 64, 1.5, 3 + Math.random() * 3);
    }
    ctx.fillStyle = PALETTE.gold;
    for (let x = 32; x < 256; x += 64) {
      ctx.beginPath();
      ctx.arc(x, 32, 11, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
