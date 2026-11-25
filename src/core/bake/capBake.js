/**
 * Snow caps on any transparent sprite (trees, bushes, rocks, roofs, fences...).
 * Runs once per sprite at load. Output per sprite pixel: cap stage 1..3 (0 = none) and tone.
 */
import { lum } from '../color.js';
import { OUTLINE, TAG } from '../art/painter.js';
import { clamp, valueNoise } from '../util.js';

/** Cap depth in rows by sprite class. */
export const CAP_DEPTH = { big: 4.5, thin: 3.5, bush: 3, rock: 3, roof: 4, grass: 2 };
export const CAP_MAX_ROWS = 6;
export const CAP_SPLIT = [0.22, 0.58]; // first 22% -> stage 1, up to 58% -> stage 2, rest -> stage 3
export const CLUMP_RISE = 28; // brightness rise over 2 rows that starts a new lit clump

/** Only these materials can start a surface in the middle of a sprite ("a lit clump below a darker gap"). */
const RISE_TAGS = new Set([TAG.LEAF, TAG.ROOF, TAG.LEDGE]);
/** Vertical walls and lit windows never hold snow. */
const NO_CAP = new Set([TAG.WALL, TAG.GLOW]);

export function bakeCaps(sprite, seed) {
  const { w, h, rgba, tag } = sprite;
  const N = w * h;
  const b = new Float32Array(N);
  const vals = [];
  let bmin = 255;
  let bmax = 0;
  for (let i = 0; i < N; i++) {
    if (!rgba[i * 4 + 3]) continue;
    b[i] = lum(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);
    vals.push(b[i]);
    if (b[i] < bmin) bmin = b[i];
    if (b[i] > bmax) bmax = b[i];
  }
  vals.sort((a, c) => a - c);
  const pct = (q) => vals[Math.floor(q * (vals.length - 1))] ?? 0;
  const lo = pct(0.1);
  const hi = Math.max(lo + 1, pct(0.95));
  const range = Math.max(1, bmax - bmin);
  const thr = bmin + 0.1 * range;
  const depth = CAP_DEPTH[sprite.capClass] ?? 3;

  // 1. find surfaces column by column, and how far below its surface each pixel is
  const off = new Int16Array(N).fill(-1);
  const surf = new Uint8Array(N);
  const opaque = (i) => rgba[i * 4 + 3] > 0;
  for (let x = 0; x < w; x++) {
    let start = -100;
    for (let y = 0; y < h; y++) {
      const i = y * w + x;
      if (!opaque(i)) {
        start = -100;
        continue;
      }
      let isStart = y === 0 || !opaque(i - w);
      if (!isStart && y >= 2 && RISE_TAGS.has(tag[i] & 15) && opaque(i - 2 * w) && b[i] - b[i - 2 * w] > CLUMP_RISE) {
        isStart = true;
      }
      if (isStart && y - start > 2) {
        start = y;
        surf[i] = 1;
      }
      off[i] = y - start;
    }
  }

  // 2. candidates: lit pixels a few rows under a surface
  const cand = [];
  for (let i = 0; i < N; i++) {
    if (!opaque(i) || off[i] < 0 || NO_CAP.has(tag[i] & 15)) continue;
    const x = i % w;
    const y = (i / w) | 0;
    const colDepth = Math.min(CAP_MAX_ROWS, depth * (0.75 + 0.5 * valueNoise(x * 0.35, 0.5, seed)));
    const o = off[i];
    if (o >= colDepth) continue;
    if (o === 0 && tag[i] & OUTLINE) continue; // the top outline stays
    if (b[i] <= thr) continue; // only pixels above 10% of the sprite's brightness range
    const darkness = 1 - (b[i] - bmin) / range;
    const noise = valueNoise(x * 0.45, y * 0.45, seed + 7);
    cand.push([0.35 * (o / colDepth) + 0.25 * darkness + 0.4 * noise, i]);
  }
  cand.sort((a, c) => a[0] - c[0]);

  const stage = new Uint8Array(N);
  const tone = new Uint8Array(N);
  const rank = new Float32Array(N).fill(-1);
  for (const [r, i] of cand) rank[i] = r;
  cand.forEach(([, i], k) => {
    const q = k / cand.length;
    stage[i] = q < CAP_SPLIT[0] ? 1 : q < CAP_SPLIT[1] ? 2 : 3;
  });
  for (let i = 0; i < N; i++) {
    if (opaque(i)) tone[i] = Math.floor(clamp(((b[i] - lo) / (hi - lo)) * 5, 0, 4.999));
  }
  return { stage, tone, surf, off, rank, candidates: cand.length };
}
