/**
 * Small image-field helpers shared by the bakes: distance fields, blurs,
 * percentiles and smoothed noise. Fields are Float32Array of size W*H.
 */
import { hash3 } from '../util.js';

/**
 * Exact Euclidean distance from every pixel of class 1 in `mask` to the
 * nearest pixel of class 0 (and, when `outside` is true, the reverse for
 * class-0 pixels within `maxOut` of the class-1 bounding box).
 * Brute force against boundary pixels: tiny scenes, so this is fast and exact.
 */
export function distanceToOther(mask, W, H, { outside = false, maxOut = 12 } = {}) {
  const inB = [];
  const outB = [];
  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const m = mask[i];
      if (m) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
      const edge =
        (x > 0 && mask[i - 1] !== m) ||
        (x < W - 1 && mask[i + 1] !== m) ||
        (y > 0 && mask[i - W] !== m) ||
        (y < H - 1 && mask[i + W] !== m);
      if (edge) (m ? inB : outB).push(x, y);
    }
  }
  const dist = new Float32Array(W * H).fill(Infinity);
  const nearest = (x, y, list) => {
    let best = Infinity;
    for (let k = 0; k < list.length; k += 2) {
      const dx = list[k] - x;
      const dy = list[k + 1] - y;
      const d = dx * dx + dy * dy;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  };
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * W + x;
      if (mask[i]) dist[i] = nearest(x, y, outB);
    }
  }
  if (outside) {
    for (let y = Math.max(0, y0 - maxOut); y <= Math.min(H - 1, y1 + maxOut); y++) {
      for (let x = Math.max(0, x0 - maxOut); x <= Math.min(W - 1, x1 + maxOut); x++) {
        const i = y * W + x;
        if (!mask[i]) dist[i] = nearest(x, y, inB);
      }
    }
  }
  return dist;
}

/** Separable box blur with clamped edges. */
export function boxBlur(src, W, H, r) {
  const tmp = new Float32Array(W * H);
  const out = new Float32Array(W * H);
  const n = 2 * r + 1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += src[y * W + Math.min(W - 1, Math.max(0, x + k))];
      tmp[y * W + x] = s / n;
    }
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += tmp[Math.min(H - 1, Math.max(0, y + k)) * W + x];
      out[y * W + x] = s / n;
    }
  }
  return out;
}

/** q-th percentile (0..1) of values where mask is set. */
export function percentile(values, mask, q) {
  const list = [];
  for (let i = 0; i < values.length; i++) if (!mask || mask[i]) list.push(values[i]);
  list.sort((a, b) => a - b);
  return list[Math.min(list.length - 1, Math.max(0, Math.floor(q * (list.length - 1))))];
}

/** White noise in [-1, 1], then box-smoothed with radius r ("smooth3x3" is r = 1). */
export function smoothNoise(W, H, seed, r) {
  const n = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) n[y * W + x] = hash3(x, y, seed) * 2 - 1;
  return r > 0 ? boxBlur(n, W, H, r) : n;
}

/** Normalises a field to zero mean and the given standard deviation. */
export function normalise(f, std = 1) {
  let m = 0;
  for (const v of f) m += v;
  m /= f.length;
  let s = 0;
  for (const v of f) s += (v - m) * (v - m);
  s = Math.sqrt(s / f.length) || 1;
  const out = new Float32Array(f.length);
  for (let i = 0; i < f.length; i++) out[i] = ((f[i] - m) / s) * std;
  return out;
}
