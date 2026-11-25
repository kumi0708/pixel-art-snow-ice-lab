import { bayer } from '../color.js';
import { P } from '../palettes.js';
import { clamp, fbm, hash3, valueNoise } from '../util.js';
import { distanceToOther } from '../bake/fields.js';

export const W = 320;
export const H = 180;

/** The pond is a union of ellipses with a noisy shoreline. */
const POND = [
  { cx: 231, cy: 114, rx: 46, ry: 21 },
  { cx: 199, cy: 108, rx: 20, ry: 13 },
  { cx: 258, cy: 121, rx: 25, ry: 15 },
  { cx: 238, cy: 101, rx: 24, ry: 11 },
];
export const POND_CENTER = [232, 113];

/** Footpaths: Catmull-Rom curves through these points. w = half width in px. */
export const PATHS = [
  { pts: [[42, 81], [46, 93], [62, 108], [86, 124], [106, 140], [120, 158], [128, 186]], w: 6.2 },
  { pts: [[98, 133], [124, 141], [154, 146], [182, 148], [207, 143]], w: 4.6 },
];

function catmull(pts, step = 0.04) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let t = 0; t < 1; t += step) {
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/**
 * Builds the summer ground: grass meadow, dark forest floor along the top,
 * dirt paths, a sandy / muddy shore and the still pond water.
 * Also returns the masks the bakes need (water, path, edge, forest).
 */
export function makeGround(seed) {
  const N = W * H;
  const rgb = new Uint8ClampedArray(N * 3);
  const water = new Uint8Array(N);
  const path = new Float32Array(N);
  const forest = new Float32Array(N);
  const kind = new Uint8Array(N); // 0 grass, 1 forest, 2 path, 3 shore, 4 water

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let v = 1e9;
      for (const e of POND) v = Math.min(v, ((x + 0.5 - e.cx) / e.rx) ** 2 + ((y + 0.5 - e.cy) / e.ry) ** 2);
      v += (fbm(x * 0.09, y * 0.12, seed + 50, 3) - 0.5) * 0.35;
      water[y * W + x] = v < 1 ? 1 : 0;
      const edgeY = 37 + (valueNoise(x * 0.045, 0.5, seed + 3) - 0.5) * 12 + (valueNoise(x * 0.17, 2.5, seed + 4) - 0.5) * 6;
      forest[y * W + x] = clamp((edgeY - y) / 9, 0, 1);
    }
  }

  for (const pth of PATHS) {
    const pts = catmull(pth.pts);
    pts.forEach(([px, py], k) => {
      const w = pth.w * (0.85 + 0.3 * valueNoise(k * 0.05, 7, seed));
      for (let y = Math.floor(py - w - 2); y <= Math.ceil(py + w + 2); y++) {
        for (let x = Math.floor(px - w - 2); x <= Math.ceil(px + w + 2); x++) {
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          const d = Math.hypot(x + 0.5 - px, y + 0.5 - py) + (valueNoise(x * 0.5, y * 0.5, seed + 8) - 0.5) * 1.6;
          const i = y * W + x;
          path[i] = Math.max(path[i], clamp(1 - d / w, 0, 1));
        }
      }
    });
  }
  // packed-dirt yard in front of the cabin door
  for (let y = 76; y < 96; y++) {
    for (let x = 26; x < 62; x++) {
      const d = Math.hypot((x - 43) / 15, (y - 84) / 7) + (valueNoise(x * 0.4, y * 0.4, seed + 9) - 0.5) * 0.3;
      const i = y * W + x;
      path[i] = Math.max(path[i], clamp((1 - d) * 1.3, 0, 0.75));
    }
  }

  const shoreDist = distanceToOther(water, W, H, { outside: true, maxOut: 10 });
  const tone = new Float32Array(N);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (water[i]) continue;
      const n1 = fbm(x / 26, y / 16, seed + 1, 3);
      const n2 = valueNoise(x * 0.5, y * 0.7, seed + 2);
      const f = forest[i];
      let t = 2.4 + n1 * 3.4 + (n2 - 0.5) * 1.3 - f * 2.5 + (bayer(x, y) - 0.5) * 0.9;
      tone[i] = clamp(Math.round(t), 1, 6);
      if (hash3(x, y, seed + 3) < 0.1 && f < 0.5) tone[i] = clamp(tone[i] + 1, 1, 7);
      if (y > 0 && hash3(x, y - 1, seed + 3) < 0.1 && f < 0.5) tone[i] = clamp(tone[i] - 1, 1, 7);
    }
  }

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const o = i * 3;
      let c;
      if (water[i]) {
        kind[i] = 4;
        continue;
      }
      const f = forest[i];
      const sd = shoreDist[i];
      const pv = path[i];
      const n2 = valueNoise(x * 0.5, y * 0.7, seed + 2);
      if (f > 0.55 || (f > 0.2 && bayer(x, y) < (f - 0.2) / 0.35)) {
        kind[i] = 1;
        const ft = clamp(Math.round(1 + fbm(x / 14, y / 9, seed + 5, 3) * 4 + (bayer(x, y) - 0.5)), 0, 5);
        c = P.forest[ft];
        if (hash3(x, y, seed + 6) < 0.07) c = P.litter[hash3(x, y, seed + 7) < 0.5 ? 1 : 2];
      } else {
        c = P.grass[tone[i]];
      }
      if (pv > 0.04 && !(pv < 0.2 && bayer(x, y) > pv / 0.2)) {
        kind[i] = 2;
        let dt = 1.6 + pv * 2.6 + (n2 - 0.5) * 1.5 + (bayer(x, y) - 0.5) * 0.8;
        if (f > 0.5) dt -= 1;
        c = P.dirt[clamp(Math.round(dt), 1, 5)];
        if (pv > 0.2 && pv < 0.75 && hash3(x, y, seed + 10) < 0.035) c = P.pebble[2];
        else if (pv > 0.2 && y > 0 && hash3(x, y - 1, seed + 10) < 0.035) c = P.pebble[0];
      }
      if (sd <= 3.6) {
        kind[i] = 3;
        const dx = x - POND_CENTER[0];
        const dy = y - POND_CENTER[1];
        const south = dy / Math.hypot(dx, dy * 2) > -0.25;
        if (sd <= 1.5) c = P.mud[clamp(Math.round(n2 * 2 + bayer(x, y) - 0.5), 0, 2)];
        else if (south) {
          c = P.sand[clamp(Math.round(1 + n2 * 3 + (bayer(x, y) - 0.5)), 0, 4)];
          if (hash3(x, y, seed + 12) < 0.05) c = P.pebble[1];
        } else c = P.grass[clamp(tone[i] - 2, 0, 3)];
      }
      rgb[o] = c[0];
      rgb[o + 1] = c[1];
      rgb[o + 2] = c[2];
    }
  }

  // flowers and mushrooms
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (kind[i] !== 0 && kind[i] !== 1) continue;
      if (kind[i] === 1) {
        if (hash3(x, y, seed + 20) < 0.004 && kind[i + W] === 1) {
          setPx(rgb, i, P.berry[1]);
          setPx(rgb, i + W, P.sand[4]);
        }
        continue;
      }
      if (shoreDist[i] < 5 || path[i] > 0) continue;
      const patch = fbm(x / 22, y / 15, seed + 21, 2);
      if (patch < 0.6 || hash3(x, y, seed + 22) > 0.04) continue;
      const kindF = Math.floor(hash3(Math.floor(x / 24), Math.floor(y / 16), seed + 23) * 5);
      if (kindF === 0 && hash3(x, y, seed + 24) < 0.5) {
        setPx(rgb, i, P.flower[5]);
        for (const j of [i - 1, i + 1, i - W, i + W]) setPx(rgb, j, P.flower[0]);
      } else {
        setPx(rgb, i, P.flower[kindF <= 2 ? 1 : kindF === 3 ? 2 : 3]);
        setPx(rgb, i + W, P.grass[1]);
      }
    }
  }

  const still = makeStillWater(seed, water, shoreDist);
  for (let i = 0; i < N; i++) {
    if (!water[i]) continue;
    rgb[i * 3] = still[i * 3];
    rgb[i * 3 + 1] = still[i * 3 + 1];
    rgb[i * 3 + 2] = still[i * 3 + 2];
  }

  const edge = new Float32Array(N);
  for (let i = 0; i < N; i++) if (!water[i]) edge[i] = clamp(1 - (shoreDist[i] - 1) / 2.5, 0, 1);

  return { W, H, rgb, water, path, forest, kind, shoreDist, edge, still };
}

function setPx(rgb, i, c) {
  rgb[i * 3] = c[0];
  rgb[i * 3 + 1] = c[1];
  rgb[i * 3 + 2] = c[2];
}

/**
 * Still water: shallow (light) at the shore to deep (dark) in the middle,
 * dark tree reflections under the north shore and a few static sky streaks.
 * This still copy is the input for the ice. Live ripples are added per frame.
 */
function makeStillWater(seed, water, dist) {
  const rgb = new Uint8ClampedArray(W * H * 3);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!water[i]) continue;
      const d = dist[i];
      const t = clamp((d - 1) / 9, 0, 1);
      let idx = 6.2 - t * 5 + (fbm(x * 0.07, y * 0.15, seed + 30, 3) - 0.5) * 1.2 + (bayer(x, y) - 0.5) * 0.9;
      idx = clamp(Math.round(idx), 1, 7);
      let c = P.water[idx];
      let up = 0;
      while (up < 12 && y - up - 1 >= 0 && water[i - (up + 1) * W]) up++;
      if (up < 12 && d > 1.2) {
        const r = 1 - up / 12;
        if (r * 1.25 > bayer(x, y) + 0.15) c = P.reflect[clamp(Math.round(r * 2 + (hash3(x, y, seed) - 0.5)), 0, 2)];
      }
      if (d > 3 && valueNoise(x * 0.09, y * 0.95, seed + 31) > 0.8) c = P.water[Math.min(8, idx + 2)];
      if (d < 1.3 && hash3(x, y, seed + 32) < 0.3) c = P.water[7];
      rgb[i * 3] = c[0];
      rgb[i * 3 + 1] = c[1];
      rgb[i * 3 + 2] = c[2];
    }
  }
  return rgb;
}
