import { bayer } from '../color.js';
import { clamp, hash3, lerp, valueNoise } from '../util.js';
import { TAG } from './painter.js';

/** One light for the whole scene: from the top-left, slightly toward the viewer. */
export const LIGHT = [-0.52, -0.7, 0.49];

/** Lambert term of a unit sphere at normalised offset (dx, dy). Range about -0.9..1. */
export function sphereLight(dx, dy) {
  const d2 = dx * dx + dy * dy;
  const s = d2 > 1 ? 1 / Math.sqrt(d2) : 1;
  const nx = dx * s;
  const ny = dy * s;
  const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
  return nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2];
}

/**
 * Worley cell lookup. Each cell is a small "bunch of leaves": its offset
 * gives a mini normal, and f2 - f1 near zero marks the crease between bunches.
 */
export function leafCell(x, y, seed, cell) {
  const gx = Math.floor(x / cell);
  const gy = Math.floor(y / cell);
  let f1 = 1e9;
  let f2 = 1e9;
  let nx = 0;
  let ny = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const px = (gx + i + 0.2 + 0.6 * hash3(gx + i, gy + j, seed)) * cell;
      const py = (gy + j + 0.2 + 0.6 * hash3(gx + i, gy + j, seed + 77)) * cell;
      const dx = x + 0.5 - px;
      const dy = y + 0.5 - py;
      const d = dx * dx + dy * dy;
      if (d < f1) {
        f2 = f1;
        f1 = d;
        nx = dx;
        ny = dy;
      } else if (d < f2) f2 = d;
    }
  }
  return { f1: Math.sqrt(f1), f2: Math.sqrt(f2), nx, ny };
}

/** Maps a light value to a palette tone (1..n-1, 0 is reserved for outlines) with ordered dither. */
export function lightToTone(L, n, x, y, bias = 0, spread = 0.6) {
  const t = 1 + ((L + 0.6) / 1.55) * (n - 2) + bias + (bayer(x, y) - 0.5) * spread;
  return clamp(Math.round(t), 1, n - 1);
}

/**
 * A foliage clump: a lit sphere with a scalloped silhouette, covered in
 * small leaf bunches (mini spheres) separated by dark creases.
 */
export function drawClump(p, c, palette, opts = {}) {
  const { cx, cy, r } = c;
  const ry = c.ry ?? r;
  const seed = opts.seed ?? 1;
  const lobes = opts.lobes ?? 7;
  const scallop = opts.scallop ?? 0.13;
  const cell = opts.cell ?? 4.2;
  const tag = opts.tag ?? TAG.LEAF;
  const group = opts.group ?? -1;
  const bias = opts.bias ?? 0;
  const n = palette.length;
  const phase = hash3(seed, 3, 9) * Math.PI * 2;
  for (let y = Math.floor(cy - ry * 1.25); y <= Math.ceil(cy + ry * 1.25); y++) {
    for (let x = Math.floor(cx - r * 1.25); x <= Math.ceil(cx + r * 1.25); x++) {
      const dx = (x + 0.5 - cx) / r;
      const dy = (y + 0.5 - cy) / ry;
      const ang = Math.atan2(dy, dx);
      const lobe = Math.floor(((ang + Math.PI) / (2 * Math.PI)) * lobes * 2);
      const edge = 1 + scallop * (0.55 * Math.sin(ang * lobes + phase) + 0.45 * (hash3(lobe, seed, 5) * 2 - 1));
      if (Math.hypot(dx, dy) > edge) continue;
      if (opts.clipBottom !== undefined && y > opts.clipBottom) continue;
      const Lmain = sphereLight(dx / edge, dy / edge);
      const lc = leafCell(x, y, seed, cell);
      const k = cell * 0.75;
      const Lmini = sphereLight(clamp(lc.nx / k, -1, 1), clamp(lc.ny / k, -1, 1));
      const crease = lc.f2 - lc.f1 < 0.8 ? 0.3 : 0;
      const L = 0.7 * Lmain + 0.42 * Lmini - crease + (hash3(x, y, seed + 11) - 0.5) * 0.1;
      p.put(x, y, palette, lightToTone(L, n, x, y, bias), tag, group);
    }
  }
}

/** Tapered trunk with a root flare and bark streaks, lit from the left. */
export function drawTrunk(p, cx, yTop, yBot, hwTop, hwBot, palette, seed, opts = {}) {
  const lean = opts.lean ?? 0;
  for (let y = Math.floor(yTop); y <= yBot; y++) {
    const t = (y - yTop) / Math.max(1, yBot - yTop);
    let hw = lerp(hwTop, hwBot, t);
    const fromBot = yBot - y;
    if (fromBot < 3) hw += (3 - fromBot) * (opts.flare ?? 0.9);
    const ox = cx + lean * (1 - t);
    for (let x = Math.floor(ox - hw - 1); x <= Math.ceil(ox + hw + 1); x++) {
      const u = (x + 0.5 - ox) / hw;
      if (Math.abs(u) > 1) continue;
      let tone = u < -0.45 ? 4 : u < 0.05 ? 3 : u < 0.55 ? 2 : 1;
      if (hash3(x, Math.floor(y / 3) + x * 5, seed) < 0.22) tone -= 1;
      if (fromBot === 0 && Math.abs(u) > 0.6) tone -= 1;
      p.put(x, y, palette, tone, opts.tag ?? TAG.WOOD);
    }
  }
}

/** Soft value-noise helper used by several props. */
export const softNoise = (x, y, seed, s = 0.35) => valueNoise(x * s, y * s, seed);
