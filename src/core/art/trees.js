import { P } from '../palettes.js';
import { Rng, hash3 } from '../util.js';
import { Painter, TAG } from './painter.js';
import { LIGHT, drawClump, drawTrunk, lightToTone } from './shading.js';

/** Trunk pixels right under the canopy sit in its shadow. */
function shadeUnderCanopy(p, rows = 3) {
  for (let x = 0; x < p.w; x++) {
    for (let y = 1; y < p.h; y++) {
      const i = y * p.w + x;
      if ((p.tag[i] & 15) === TAG.WOOD && (p.tag[i - p.w] & 15) === TAG.LEAF) {
        for (let k = 0; k < rows; k++) p.shift(x, y + k, k === 0 ? -2 : -1);
      }
    }
  }
}

/** Big round tree: six leaf clumps, each lit from the top-left, lower clumps in front. */
export function makeOak(seed, s = 1) {
  const rng = new Rng(seed);
  const w = Math.round(48 * s);
  const h = Math.round(52 * s);
  const p = new Painter(w, h);
  const cx = w / 2 + rng.range(-1, 1);
  const base = h - 2;
  drawTrunk(p, cx, h * 0.48, base, 2.4 * s, 3.2 * s, P.bark, seed, { lean: rng.range(-1.5, 1.5) });
  const R = 10.2 * s;
  const clumps = [
    { cx: cx + rng.range(-2, 2), cy: R + 1.5, r: R * rng.range(0.9, 1.02) },
    { cx: cx - R * 0.92, cy: R * 1.55, r: R * rng.range(0.82, 0.94) },
    { cx: cx + R * 0.95, cy: R * 1.5, r: R * rng.range(0.84, 0.96) },
    { cx: cx - R * 1.32, cy: R * 2.4, r: R * rng.range(0.72, 0.84) },
    { cx: cx + R * 1.3, cy: R * 2.35, r: R * rng.range(0.74, 0.86) },
    { cx: cx + rng.range(-2, 2), cy: R * 2.5, r: R * rng.range(0.92, 1.02) },
  ].sort((a, b) => a.cy - b.cy);
  clumps.forEach((c, i) => drawClump(p, c, P.oak, { seed: seed * 31 + i, group: i, cell: 4.3 * s }));
  p.contactShade(2);
  shadeUnderCanopy(p);
  p.sparkle(seed + 5, 0.05, P.oak.length - 2);
  p.outline();
  return p.toSprite({
    name: 'oak',
    capClass: 'big',
    ax: cx,
    ay: base,
    canopy: true,
    shadow: { dx: 7, dy: 0, rx: R * 1.6, ry: R * 0.52 },
  });
}

/** Thin tree: white trunk with dark marks, small airy yellow-green clumps. */
export function makeBirch(seed, s = 1) {
  const rng = new Rng(seed);
  const w = Math.round(30 * s);
  const h = Math.round(58 * s);
  const p = new Painter(w, h);
  const cx = w / 2;
  const base = h - 2;
  const top = Math.round(h * 0.2);
  const bend = rng.range(-1.4, 1.4);
  const trunkX = (y) => Math.round(cx - 1.5 + bend * Math.sin(((y - top) / (base - top)) * Math.PI));
  for (let b = 0; b < 5; b++) {
    const by = top + 3 + b * 4 + rng.int(0, 2);
    const dir = b % 2 ? 1 : -1;
    const len = rng.int(4, 8);
    for (let k = 1; k <= len; k++) {
      p.put(trunkX(by) + (dir > 0 ? 2 : 0) + dir * k, by - Math.floor(k * 0.75), P.birchBark, 1, TAG.WOOD);
    }
  }
  for (let y = top; y <= base; y++) {
    const x0 = trunkX(y);
    const wid = y > base - 2 ? 4 : 3;
    for (let k = 0; k < wid; k++) {
      let tone = k === 0 ? 5 : k === 1 ? 4 : 2;
      const mark = hash3(Math.floor(y / 2), seed, 3) < 0.3 && hash3(k, y, seed) < 0.7;
      if (mark) tone = k === 0 ? 1 : 0;
      if (y === base) tone = Math.min(tone, 2);
      p.put(x0 + k - (wid > 3 ? 1 : 0), y, P.birchBark, tone, TAG.WOOD);
    }
  }
  const clumps = [];
  for (let i = 0; i < 8; i++) {
    const a = rng.range(0, Math.PI * 2);
    const rr = Math.sqrt(rng.next());
    clumps.push({
      cx: cx + Math.cos(a) * rr * 8 * s,
      cy: (17 + Math.sin(a) * rr * 12) * s,
      r: rng.range(3.6, 5.4) * s,
    });
  }
  clumps
    .sort((a, b) => a.cy - b.cy)
    .forEach((c, i) => drawClump(p, c, P.birch, { seed: seed * 17 + i, group: i, cell: 3.3, scallop: 0.17, lobes: 6 }));
  p.contactShade(2);
  p.sparkle(seed + 9, 0.06, P.birch.length - 2);
  p.outline((tag) => (tag & 15) === TAG.LEAF);
  return p.toSprite({
    name: 'birch',
    capClass: 'thin',
    ax: cx,
    ay: base,
    canopy: true,
    shadow: { dx: 5, dy: 0, rx: 9 * s, ry: 3 * s },
  });
}

/** Conifer: five stacked tiers, each with a jagged drooping lower edge. Upper tiers overlap lower ones. */
export function makePine(seed, s = 1) {
  const w = Math.round(30 * s);
  const h = Math.round(60 * s);
  const p = new Painter(w, h);
  const cx = w / 2;
  const base = h - 2;
  drawTrunk(p, cx, h - 12, base, 1.6, 2.2, P.bark, seed, { flare: 0.6 });
  const tiers = 5;
  const n = P.pine.length;
  for (let i = tiers - 1; i >= 0; i--) {
    const yTop = (1 + i * 8.6) * s;
    const height = (12 + i * 1.4) * s;
    const yBot = yTop + height;
    const maxHW = (4.2 + i * 2.5) * s;
    for (let y = Math.floor(yTop); y <= Math.ceil(yBot) + 3; y++) {
      const v = (y + 0.5 - yTop) / height;
      if (v < 0) continue;
      const hw = maxHW * Math.min(1, Math.pow(v, 0.85)) + 0.5;
      for (let x = Math.floor(cx - maxHW - 1); x <= Math.ceil(cx + maxHW + 1); x++) {
        const dx = x + 0.5 - cx;
        if (Math.abs(dx) > hw) continue;
        const spike = (x + i * 2) % 3 === 0 ? 1.6 : 0;
        const edgeY = yBot + 1.8 * Math.pow(Math.abs(dx) / maxHW, 2) + spike - 1;
        if (y > edgeY) continue;
        const u = dx / Math.max(1.5, hw);
        const vv = Math.min(1.2, v);
        const nx = u * 0.8;
        const ny = -0.25 + vv * 0.85;
        const nz = 0.6;
        let L = (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / Math.hypot(nx, ny, nz);
        const streak = hash3(Math.floor(Math.abs(dx) * 0.9 - (y - yTop) * 0.55), i * 7 + (dx < 0 ? 1 : 0), seed);
        L += (streak - 0.5) * 0.38 + (hash3(x, y, seed) - 0.5) * 0.12;
        if (y > edgeY - 1.2) L -= 0.25;
        p.put(x, y, P.pine, lightToTone(L, n, x, y, 0.25), TAG.LEAF, tiers - 1 - i);
      }
    }
  }
  p.sparkle(seed + 3, 0.035, n - 2);
  p.outline();
  return p.toSprite({
    name: 'pine',
    capClass: 'thin',
    ax: cx,
    ay: base,
    canopy: true,
    shadow: { dx: 6, dy: 0, rx: 10 * s, ry: 3.4 * s },
  });
}

/** Low bush: three clumps, optional berries. */
export function makeBush(seed, s = 1, opts = {}) {
  const rng = new Rng(seed);
  const w = Math.round(22 * s);
  const h = Math.round(15 * s);
  const p = new Painter(w, h);
  const r = 5.2 * s;
  const clumps = [
    { cx: w * 0.5 + rng.range(-1, 1), cy: h - r * 1.45, r: r * rng.range(0.95, 1.05) },
    { cx: w * 0.3, cy: h - r * 0.95, r: r * rng.range(0.85, 0.98) },
    { cx: w * 0.7, cy: h - r * 1.0, r: r * rng.range(0.88, 1.0) },
  ].sort((a, b) => a.cy - b.cy);
  clumps.forEach((c, i) =>
    drawClump(p, c, P.bush, { seed: seed * 13 + i, group: i, cell: 3.4, clipBottom: h - 1 }),
  );
  p.contactShade(2);
  if (opts.berries) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (p.tone[i] >= P.bush.length - 3 && hash3(x, y, seed + 21) < 0.06) {
          p.put(x, y, P.berry, 2, TAG.LEAF, p.group[i]);
          if (p.has(x, y + 1)) p.put(x, y + 1, P.berry, 0, TAG.LEAF, p.group[i]);
        }
      }
    }
  }
  p.outline();
  return p.toSprite({
    name: 'bush',
    capClass: 'bush',
    ax: w / 2,
    ay: h - 1,
    canopy: true,
    shadow: { dx: 3, dy: 0, rx: w * 0.5, ry: 2.6 * s },
  });
}
