import { lerp } from './util.js';

export function hex(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Converts a list of '#rrggbb' strings into [r, g, b] triples. */
export const pal = (list) => list.map(hex);

/** Brightness used everywhere in the bake: 30R + 59G + 11B (0..255 scale). */
export const lum = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;

const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** 4x4 ordered-dither threshold in (0, 1). */
export const bayer = (x, y) => (B4[((y & 3) << 2) | (x & 3)] + 0.5) / 16;

/**
 * Winter light grade.
 *   c' = (c * (1 - 0.35k) + grey * 0.35k) * (1 - 0.12k, 1 - 0.05k, 1 + 0.10k)
 *   grey = 0.30R + 0.59G + 0.11B
 * Desaturates toward grey, then tints cold (less red, more blue).
 * Writes into out[o..o+2] (a Uint8ClampedArray clamps and rounds for us).
 */
export function grade(r, g, b, k, out, o = 0) {
  if (k <= 0) {
    out[o] = r;
    out[o + 1] = g;
    out[o + 2] = b;
    return;
  }
  const m = 0.35 * k;
  const grey = (0.3 * r + 0.59 * g + 0.11 * b) * m;
  const keep = 1 - m;
  out[o] = (r * keep + grey) * (1 - 0.12 * k);
  out[o + 1] = (g * keep + grey) * (1 - 0.05 * k);
  out[o + 2] = (b * keep + grey) * (1 + 0.1 * k);
}

/** Shadows are a multiply. Summer shadows are deep; winter shadows are lighter and blue (snow bounce). */
export const SHADOW_SUMMER = [0.56, 0.62, 0.74];
export const SHADOW_WINTER = [0.66, 0.74, 0.92];

export function shadowMultiply(k) {
  return [0, 1, 2].map((i) => lerp(SHADOW_SUMMER[i], SHADOW_WINTER[i], k));
}
