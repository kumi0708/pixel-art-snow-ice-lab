/** Image composition helpers for the README figures (Node only). */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { encodePNG } from './png.js';

export const BG = [12, 17, 29];

export class Img {
  constructor(w, h, fill = BG) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      this.data[i * 4] = fill[0];
      this.data[i * 4 + 1] = fill[1];
      this.data[i * 4 + 2] = fill[2];
      this.data[i * 4 + 3] = 255;
    }
  }
  set(x, y, c) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const o = (y * this.w + x) * 4;
    this.data[o] = c[0];
    this.data[o + 1] = c[1];
    this.data[o + 2] = c[2];
    this.data[o + 3] = 255;
  }
  get(x, y) {
    const o = (y * this.w + x) * 4;
    return [this.data[o], this.data[o + 1], this.data[o + 2]];
  }
}

export function fromRGBA(rgba, w, h) {
  const img = new Img(w, h);
  img.data.set(rgba);
  return img;
}

export function crop(img, x0, y0, w, h) {
  const out = new Img(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sx = x + x0;
      const sy = y + y0;
      if (sx < 0 || sy < 0 || sx >= img.w || sy >= img.h) continue;
      out.set(x, y, img.get(sx, sy));
    }
  }
  return out;
}

export function scale(img, k) {
  const out = new Img(img.w * k, img.h * k);
  for (let y = 0; y < out.h; y++) {
    for (let x = 0; x < out.w; x++) {
      const s = (((y / k) | 0) * img.w + ((x / k) | 0)) * 4;
      const d = (y * out.w + x) * 4;
      out.data[d] = img.data[s];
      out.data[d + 1] = img.data[s + 1];
      out.data[d + 2] = img.data[s + 2];
    }
  }
  return out;
}

export function paste(dst, src, x0, y0) {
  for (let y = 0; y < src.h; y++) {
    for (let x = 0; x < src.w; x++) dst.set(x + x0, y + y0, src.get(x, y));
  }
}

export function row(imgs, gap = 8, bg = BG) {
  const w = imgs.reduce((s, i) => s + i.w, 0) + gap * (imgs.length - 1);
  const h = Math.max(...imgs.map((i) => i.h));
  const out = new Img(w, h, bg);
  let x = 0;
  for (const i of imgs) {
    paste(out, i, x, Math.floor((h - i.h) / 2));
    x += i.w + gap;
  }
  return out;
}

export function col(imgs, gap = 8, bg = BG) {
  const w = Math.max(...imgs.map((i) => i.w));
  const h = imgs.reduce((s, i) => s + i.h, 0) + gap * (imgs.length - 1);
  const out = new Img(w, h, bg);
  let y = 0;
  for (const i of imgs) {
    paste(out, i, Math.floor((w - i.w) / 2), y);
    y += i.h + gap;
  }
  return out;
}

export function grid(imgs, cols, gap = 8, bg = BG) {
  const rows = [];
  for (let k = 0; k < imgs.length; k += cols) rows.push(row(imgs.slice(k, k + cols), gap, bg));
  return col(rows, gap, bg);
}

/** Uniform cell size so a grid lines up. */
export function pad(img, w, h, bg = BG) {
  const out = new Img(w, h, bg);
  paste(out, img, Math.floor((w - img.w) / 2), Math.floor((h - img.h) / 2));
  return out;
}

export function savePNG(img, path) {
  mkdirSync(dirname(path), { recursive: true });
  const buf = encodePNG(img.data, img.w, img.h);
  writeFileSync(path, buf);
  return buf.length;
}

export function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Perceptual-ish heat ramp for 0..1 values (dark blue -> cyan -> yellow -> white). */
export function heat(v) {
  const stops = [
    [0, [20, 24, 60]],
    [0.35, [40, 120, 200]],
    [0.65, [120, 220, 200]],
    [0.85, [250, 220, 110]],
    [1, [255, 255, 240]],
  ];
  v = Math.min(1, Math.max(0, v));
  for (let k = 1; k < stops.length; k++) {
    if (v <= stops[k][0]) {
      const [t0, c0] = stops[k - 1];
      const [t1, c1] = stops[k];
      return mix(c0, c1, (v - t0) / (t1 - t0));
    }
  }
  return stops[stops.length - 1][1];
}
