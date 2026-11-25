import { lum } from '../color.js';
import { clamp, hash3 } from '../util.js';

/** Material tags stored per sprite pixel. The cap bake reads them. */
export const TAG = {
  NONE: 0,
  LEAF: 1, // foliage clumps: a lit clump below a darker gap starts a new snow surface
  WOOD: 2,
  STONE: 3,
  ROOF: 4, // shingle rows behave like leaf clumps (each row is a surface)
  WALL: 5, // vertical walls never get caps
  GLOW: 6, // emissive (lit window): never graded, never capped
  GRASS: 7,
  LEDGE: 8, // planks / flower box: horizontal ledges inside a sprite
};
export const OUTLINE = 16;
export const MATERIAL = 15;

/**
 * Sprites are painted as (palette, tone index) pairs instead of raw colours,
 * so shading passes ("darken the gap above this clump", "outline") are just
 * integer tone shifts. toSprite() resolves the tones to RGBA at the end.
 */
export class Painter {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.pal = new Array(w * h).fill(null);
    this.tone = new Int8Array(w * h).fill(-1);
    this.tag = new Uint8Array(w * h);
    this.group = new Int16Array(w * h).fill(-1);
  }

  inside(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  has(x, y) {
    return this.inside(x, y) && this.tone[y * this.w + x] >= 0;
  }

  put(x, y, palette, tone, tag = TAG.NONE, group = -1) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (!this.inside(x, y)) return;
    const i = y * this.w + x;
    this.pal[i] = palette;
    this.tone[i] = clamp(Math.round(tone), 0, palette.length - 1);
    this.tag[i] = tag;
    this.group[i] = group;
  }

  shift(x, y, d) {
    if (!this.has(x, y)) return;
    const i = y * this.w + x;
    this.tone[i] = clamp(this.tone[i] + d, 0, this.pal[i].length - 1);
  }

  /**
   * Darkens the pixels just above the top edge of every later-drawn group.
   * This is what makes a lit leaf clump "start below a darker gap", which
   * is exactly the signal the cap bake looks for.
   */
  contactShade(strength = 2) {
    const { w, h, group } = this;
    const marks = [];
    for (let y = 0; y < h - 1; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const g = group[i];
        if (g < 0) continue;
        const below = group[i + w];
        if (below > g) marks.push([x, y, -strength], [x, y - 1, -1]);
        const right = x + 1 < w ? group[i + 1] : -1;
        const left = x > 0 ? group[i - 1] : -1;
        if (right > g || left > g) marks.push([x, y, -1]);
      }
    }
    for (const [x, y, d] of marks) {
      if (y >= 0 && this.group[y * w + x] >= 0) this.shift(x, y, d);
    }
  }

  /**
   * Outlines every filled pixel that touches an empty 4-neighbour.
   * Selective outline: edges that face the light (up/left) use tone 1
   * instead of the darkest tone 0.
   */
  outline(filter = () => true) {
    const marks = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (!this.has(x, y) || !filter(this.tag[y * this.w + x], x, y)) continue;
        const up = !this.has(x, y - 1);
        const left = !this.has(x - 1, y);
        const down = !this.has(x, y + 1);
        const right = !this.has(x + 1, y);
        if (!(up || left || down || right)) continue;
        marks.push([x, y, down || right ? 0 : 1]);
      }
    }
    for (const [x, y, t] of marks) {
      const i = y * this.w + x;
      this.tone[i] = t;
      this.tag[i] |= OUTLINE;
    }
  }

  /** Brightest-tone sparkle pixels on lit areas (leaf highlights). */
  sparkle(seed, chance, minTone) {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const i = y * this.w + x;
        if (this.tone[i] < minTone || this.tag[i] & OUTLINE) continue;
        if (hash3(x, y, seed) < chance) this.tone[i] = this.pal[i].length - 1;
      }
    }
  }

  toSprite(meta) {
    const { w, h } = this;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      if (this.tone[i] < 0) continue;
      const c = this.pal[i][this.tone[i]];
      rgba[i * 4] = c[0];
      rgba[i * 4 + 1] = c[1];
      rgba[i * 4 + 2] = c[2];
      rgba[i * 4 + 3] = 255;
    }
    return { w, h, rgba, tag: this.tag.slice(), ...meta };
  }
}

/** Brightness of a resolved sprite pixel. */
export function spriteLum(s, x, y) {
  const j = (y * s.w + x) * 4;
  return lum(s.rgba[j], s.rgba[j + 1], s.rgba[j + 2]);
}
