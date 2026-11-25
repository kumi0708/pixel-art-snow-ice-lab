import { P } from '../palettes.js';
import { Rng, hash3, valueNoise } from '../util.js';
import { Painter, TAG } from './painter.js';
import { lightToTone, sphereLight } from './shading.js';

/** Chiselled rock: 2-3 lumps, normals snapped to six facets, optional moss on top. */
export function makeRock(seed, size = 8, opts = {}) {
  const rng = new Rng(seed);
  const w = Math.round(size * 1.7) + 2;
  const h = Math.round(size * 1.05) + 2;
  const p = new Painter(w, h);
  const blobs = [
    { cx: w * 0.5, cy: h * 0.58, rx: w * 0.46, ry: h * 0.5 },
    { cx: w * rng.range(0.32, 0.42), cy: h * 0.45, rx: w * 0.3, ry: h * 0.42 },
  ];
  if (rng.chance(0.6)) blobs.push({ cx: w * rng.range(0.6, 0.72), cy: h * 0.55, rx: w * 0.26, ry: h * 0.36 });
  const n = P.stone.length;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let best = 1e9;
      let b = blobs[0];
      for (const c of blobs) {
        const d = ((x + 0.5 - c.cx) / c.rx) ** 2 + ((y + 0.5 - c.cy) / c.ry) ** 2;
        if (d < best) {
          best = d;
          b = c;
        }
      }
      if (best + (hash3(x, y, seed) - 0.5) * 0.15 > 1) continue;
      const nx = (x + 0.5 - b.cx) / b.rx;
      const ny = (y + 0.5 - b.cy) / b.ry;
      const ang = Math.round(Math.atan2(ny, nx) / (Math.PI / 3)) * (Math.PI / 3);
      const len = Math.min(1, Math.hypot(nx, ny));
      const fl = len > 0.45 ? len : len * 0.6;
      let L = sphereLight(Math.cos(ang) * fl, Math.sin(ang) * fl);
      L += (valueNoise(x * 0.6, y * 0.6, seed) - 0.5) * 0.3;
      if (opts.moss && ny < -0.3 && valueNoise(x * 0.45, y * 0.6, seed + 4) > 0.42) {
        p.put(x, y, P.moss, L > 0.3 ? 2 : 1, TAG.STONE);
        continue;
      }
      p.put(x, y, P.stone, lightToTone(L, n, x, y, -0.2), TAG.STONE);
    }
  }
  let cx = Math.round(w * rng.range(0.4, 0.65));
  let cy = 0;
  while (cy < h && !p.has(cx, cy)) cy++;
  for (let k = 1; k < Math.round(h * 0.55); k++) {
    if (p.has(cx, cy + k)) p.shift(cx, cy + k, -2);
    if (rng.chance(0.4)) cx += rng.chance(0.5) ? 1 : -1;
  }
  p.outline();
  return p.toSprite({
    name: 'rock',
    capClass: 'rock',
    ax: w / 2,
    ay: h - 1,
    shadow: { dx: 3, dy: 0, rx: w * 0.5, ry: Math.max(1.5, h * 0.22) },
  });
}

/** Grass tuft: a few blades, dark at the root, bright at the tip. */
export function makeTuft(seed) {
  const rng = new Rng(seed);
  const w = 7;
  const h = 6;
  const p = new Painter(w, h);
  const blades = rng.int(4, 6);
  for (let b = 0; b < blades; b++) {
    const bx = Math.round(3 + rng.range(-2.6, 2.6));
    const bh = rng.int(2, h - 1);
    const lean = (bx - 3) * 0.35 + rng.range(-0.4, 0.4);
    for (let k = 0; k < bh; k++) {
      const x = Math.round(bx + lean * (k / bh) * 2);
      p.put(x, h - 1 - k, P.grass, 2 + Math.round((k / Math.max(1, bh - 1)) * 4), TAG.GRASS);
    }
  }
  return p.toSprite({ name: 'tuft', capClass: 'grass', ax: 3, ay: h - 1, shadow: null });
}

/** Reeds and cattails for the pond shore. */
export function makeReeds(seed) {
  const rng = new Rng(seed);
  const w = 11;
  const h = 17;
  const p = new Painter(w, h);
  const stalks = rng.int(5, 7);
  for (let s = 0; s < stalks; s++) {
    const bx = 1 + rng.range(0, w - 3);
    const sh = rng.int(8, h - 2);
    const curve = rng.range(-2.5, 2.5);
    const leaf = rng.chance(0.5);
    for (let k = 0; k < sh; k++) {
      const t = k / sh;
      const x = Math.round(bx + curve * t * t * (leaf ? 1.6 : 0.5));
      p.put(x, h - 1 - k, P.reed, 1 + Math.round(t * 3), TAG.GRASS);
    }
    if (!leaf && rng.chance(0.7)) {
      const x = Math.round(bx + curve * 0.5);
      const top = h - 1 - sh;
      for (let k = 0; k < 4; k++) {
        p.put(x, top + 1 + k, P.cattail, k === 0 ? 3 : 2, TAG.WOOD);
        p.put(x + 1, top + 1 + k, P.cattail, k === 0 ? 2 : 1, TAG.WOOD);
      }
      p.put(x, top, P.reed, 2, TAG.GRASS);
    }
  }
  return p.toSprite({ name: 'reeds', capClass: 'grass', ax: w / 2, ay: h - 1, shadow: null });
}

/** Tree stump: ringed top, bark side, little roots. */
export function makeStump(seed) {
  const w = 14;
  const h = 11;
  const p = new Painter(w, h);
  const cx = 7;
  const cy = 3.2;
  const rx = 5.6;
  const ry = 2.6;
  for (let y = 3; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5 - cx) / rx;
      const flare = y >= h - 2 ? 1.25 : 1;
      if (Math.abs(u) > flare || y > h - 1 - Math.round(u * u * 1.4)) continue;
      let tone = u < -0.5 ? 4 : u < 0 ? 3 : u < 0.5 ? 2 : 1;
      if (hash3(x, y >> 1, seed) < 0.25) tone -= 1;
      p.put(x, y, P.bark, tone, TAG.WOOD);
    }
  }
  for (let y = 0; y < 7; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      const rr = Math.hypot(dx, dy);
      if (rr > 1) continue;
      let tone;
      if (rr > 0.78) {
        p.put(x, y, P.bark, dx + dy < 0 ? 4 : 3, TAG.WOOD);
        continue;
      }
      if (rr < 0.18) tone = 1;
      else tone = Math.floor(rr * 5) % 2 ? 2 : 3;
      if (dx + dy < -0.5) tone += 1;
      p.put(x, y, P.logEnd, tone, TAG.WOOD);
    }
  }
  for (let x = 8; x < 12; x++) p.put(x, 3 + ((x - 8) >> 1), P.logEnd, 0, TAG.WOOD);
  p.outline();
  return p.toSprite({ name: 'stump', capClass: 'rock', ax: cx, ay: h - 1, shadow: { dx: 3, dy: 0, rx: 7, ry: 2 } });
}

/** Firewood stack: six log ends in a 3-2-1 pyramid. */
export function makeWoodpile(seed) {
  const w = 20;
  const h = 14;
  const p = new Painter(w, h);
  const logs = [
    [3.5, 10.5],
    [9.8, 10.6],
    [16.2, 10.4],
    [6.6, 6.7],
    [13, 6.6],
    [9.8, 2.9],
  ];
  const r = 2.95;
  logs.forEach(([lx, ly], i) => {
    for (let y = Math.floor(ly - r); y <= Math.ceil(ly + r); y++) {
      for (let x = Math.floor(lx - r); x <= Math.ceil(lx + r); x++) {
        const dx = x + 0.5 - lx;
        const dy = y + 0.5 - ly;
        const rr = Math.hypot(dx, dy) / r;
        if (rr > 1) continue;
        if (rr > 0.72) {
          p.put(x, y, P.bark, dx + dy < 0 ? 3 : 1, TAG.WOOD, i);
          continue;
        }
        let tone = rr < 0.22 ? 1 : Math.floor(rr * 4) % 2 ? 2 : 3;
        if (dx + dy < -1.2) tone += 1;
        if (hash3(i, seed) < 0.3) tone -= 1;
        p.put(x, y, P.logEnd, tone, TAG.WOOD, i);
      }
    }
  });
  p.outline();
  return p.toSprite({ name: 'woodpile', capClass: 'rock', ax: w / 2, ay: h - 1, shadow: { dx: 4, dy: 0, rx: 10, ry: 2.4 } });
}

/** Wooden arrow sign at the path fork. */
export function makeSign(seed) {
  const w = 15;
  const h = 17;
  const p = new Painter(w, h);
  for (let y = 7; y < h; y++) {
    p.put(6, y, P.wood, 4, TAG.WOOD);
    p.put(7, y, P.wood, 3, TAG.WOOD);
    p.put(8, y, P.wood, 1, TAG.WOOD);
  }
  for (let y = 2; y <= 8; y++) {
    const inset = y === 2 || y === 8 ? 2 : y === 3 || y === 7 ? 1 : 0;
    for (let x = 0; x < w - inset; x++) {
      let tone = y === 2 ? 5 : y === 8 ? 1 : y === 5 ? 2 : 3;
      if (hash3(x, y, seed) < 0.18) tone -= 1;
      p.put(x, y, P.wood, tone, TAG.WOOD);
    }
  }
  for (const x of [2, 3, 5, 7, 8, 10]) p.put(x, 4, P.wood, 0, TAG.WOOD);
  for (const x of [2, 4, 5, 7, 9, 10]) p.put(x, 6, P.wood, 0, TAG.WOOD);
  p.put(1, 3, P.metal, 2, TAG.WOOD);
  p.put(1, 7, P.metal, 2, TAG.WOOD);
  p.outline();
  return p.toSprite({ name: 'sign', capClass: 'grass', ax: 7, ay: h - 1, shadow: { dx: 4, dy: 0, rx: 6, ry: 1.6 } });
}

/** Post-and-rail fence. Thin parts are not outlined (they would turn black). */
export function makeFence(seed, posts = 5) {
  const gap = 9;
  const w = (posts - 1) * gap + 3;
  const h = 13;
  const p = new Painter(w, h);
  for (const ry of [3, 8]) {
    for (let x = 1; x < w - 1; x++) {
      p.put(x, ry, P.wood, hash3(x, ry, seed) < 0.15 ? 3 : 4, TAG.WOOD);
      p.put(x, ry + 1, P.wood, hash3(x, ry + 1, seed) < 0.2 ? 1 : 2, TAG.WOOD);
    }
  }
  for (let i = 0; i < posts; i++) {
    const x0 = i * gap;
    const top = 1 + (hash3(i, seed) < 0.4 ? 1 : 0);
    for (let y = top; y < h; y++) {
      p.put(x0, y, P.wood, 4, TAG.WOOD);
      p.put(x0 + 1, y, P.wood, 3, TAG.WOOD);
      p.put(x0 + 2, y, P.wood, 1, TAG.WOOD);
    }
    p.put(x0 + 1, top - 1, P.wood, 5, TAG.WOOD);
  }
  return p.toSprite({ name: 'fence', capClass: 'grass', ax: w / 2, ay: h - 1, shadow: { dx: 3, dy: 1, rx: w * 0.5, ry: 1.6 } });
}

/** Small jetty: eight planks (each plank is its own snow surface) and two mooring posts. */
export function makeDock(seed) {
  const w = 18;
  const h = 28;
  const p = new Painter(w, h);
  for (let y = 3; y < h; y++) {
    p.put(0, y, P.wood, 1, TAG.WOOD);
    p.put(w - 1, y, P.wood, 0, TAG.WOOD);
  }
  for (let k = 0; k < 8; k++) {
    const y0 = 3 + k * 3;
    const jitter = hash3(k, seed) < 0.3 ? -1 : 0;
    for (let x = 1; x < w - 1; x++) {
      p.put(x, y0, P.wood, 5 + jitter, TAG.LEDGE);
      p.put(x, y0 + 1, P.wood, 4 + jitter - (hash3(x, y0, seed) < 0.15 ? 1 : 0), TAG.LEDGE);
      p.put(x, y0 + 2, P.wood, 1, TAG.LEDGE);
    }
    p.put(2, y0 + 1, P.metal, 2, TAG.LEDGE);
    p.put(w - 3, y0 + 1, P.metal, 2, TAG.LEDGE);
  }
  for (const px of [0, w - 3]) {
    for (let y = 0; y < 6; y++) {
      p.put(px, y, P.wood, y === 0 ? 5 : 3, TAG.WOOD);
      p.put(px + 1, y, P.wood, y === 0 ? 4 : 2, TAG.WOOD);
      p.put(px + 2, y, P.wood, 1, TAG.WOOD);
    }
  }
  return p.toSprite({ name: 'dock', capClass: 'rock', ax: w / 2, ay: h - 1, shadow: { dx: 4, dy: -12, rx: 10, ry: 13 } });
}
