/**
 * Ground snow bake: runs once at load.
 * Output per pixel: the stage (1..4) at which snow lands there (0 = never)
 * and which of the five snow tones it uses. The renderer then only compares
 * stage <= currentStage, so every stage switches in a single frame.
 */
import { lum } from '../color.js';
import { Rng, clamp, hash3, valueNoise } from '../util.js';
import { boxBlur, normalise, percentile, smoothNoise } from './fields.js';

export const GROUND_PARAMS = {
  seeds1: 55, // stage-1 clusters per 320x180
  r1: [0.7, 2.6],
  seeds2: 90, // new stage-2 clusters
  r2: [0.8, 2.8],
  seeds2w: 25, // stage-2 clusters under trees
  r2w: [0.6, 1.8],
  seeds3w: 70, // stage-3 clusters under trees
  r3w: [1.0, 3.2],
  stretchX: [0.55, 1.0], // width stretch per cluster (wider than tall)
  stretchY: [0.85, 1.25],
  grow2: 1.8, // stage-1 clusters grown 1.8x at stage 2
  grow3: 2.6, // ...and 2.6x at stage 3
  grow3b: 1.9, // stage-2 clusters grown 1.9x at stage 3
  ring: 1.9, // loose-pixel ring reaches out to 1.9 radii
  ringChance: 0.32,
  ringChance1: 0.38,
  holes: 0.22, // share of darker-than-neighbour pixels that wait one stage
  holes3: 0.15,
  specks1: 0.004, // lone specks on open ground
  specks2: 0.012,
  shelterFill: 0.45, // stage 3 also fills all ground with shelter < 0.45 ...
  pathFill: 0.55, // ... and path < 0.55
  rough: 0.4, // smooth noise added to the cluster distance
  trodden: 0.78, // path value above this is the trodden line
  troddenSnow: 0.02, // the trodden line stays ~98% clear
};

function pickSeeds(rng, count, weight, W, rr, P) {
  const cum = new Float64Array(weight.length);
  let s = 0;
  for (let i = 0; i < weight.length; i++) {
    s += weight[i];
    cum[i] = s;
  }
  const seeds = [];
  if (s <= 0) return seeds;
  for (let k = 0; k < count; k++) {
    const v = rng.next() * s;
    let lo = 0;
    let hi = cum.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] < v) lo = mid + 1;
      else hi = mid;
    }
    seeds.push({
      x: (lo % W) + rng.next(),
      y: Math.floor(lo / W) + rng.next(),
      r: rng.range(rr[0], rr[1]),
      sx: rng.range(P.stretchX[0], P.stretchX[1]),
      sy: rng.range(P.stretchY[0], P.stretchY[1]),
    });
  }
  return seeds;
}

/** Normalised elliptical distance to the nearest seed (1.0 = on the cluster rim). */
function seedField(seeds, W, H) {
  const D = new Float32Array(W * H).fill(1e9);
  for (const s of seeds) {
    const reach = (5.2 * s.r) / Math.min(s.sx, s.sy);
    const y0 = Math.max(0, Math.floor(s.y - reach));
    const y1 = Math.min(H - 1, Math.ceil(s.y + reach));
    const x0 = Math.max(0, Math.floor(s.x - reach));
    const x1 = Math.min(W - 1, Math.ceil(s.x + reach));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dn = Math.hypot((x + 0.5 - s.x) * s.sx, (y + 0.5 - s.y) * s.sy) / s.r;
        const i = y * W + x;
        if (dn < D[i]) D[i] = dn;
      }
    }
  }
  return D;
}

export function bakeGround(scene, snowSeed, P = GROUND_PARAMS) {
  const { W, H, ground, shadow, canopy } = scene;
  const N = W * H;
  const never = ground.water; // the pond never gets ground snow

  const b = new Float32Array(N);
  const land = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    b[i] = lum(ground.rgb[i * 3], ground.rgb[i * 3 + 1], ground.rgb[i * 3 + 2]);
    land[i] = never[i] ? 0 : 1;
  }
  const p5 = percentile(b, land, 0.05);
  const p45 = percentile(b, land, 0.45);
  const p97 = percentile(b, land, 0.97);

  // Shelter: tree shadow / canopy (x0.7) plus a darkness term, blurred ~2 px.
  const raw = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const dark = clamp((p45 - b[i]) / 40, 0, 1);
    raw[i] = clamp(0.7 * Math.max(shadow[i], canopy[i]) + dark, 0, 1);
  }
  const shelter = boxBlur(boxBlur(raw, W, H, 1), W, H, 1);

  const mean3 = boxBlur(b, W, H, 1);
  const n3 = smoothNoise(W, H, snowSeed + 1, 1);
  const n5 = smoothNoise(W, H, snowSeed + 2, 2);
  const roughRaw = new Float32Array(N);
  for (let i = 0; i < N; i++) roughRaw[i] = 0.28 * n3[i] + 0.12 * n5[i];
  const rough = normalise(roughRaw, P.rough * 0.5);
  const tex = new Float32Array(N);
  const open = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    tex[i] = clamp((b[i] - mean3[i]) / 25 + 0.5, 0, 1) * (1 - 0.8 * ground.edge[i]);
    open[i] = !never[i] && ground.path[i] < 0.3 && ground.edge[i] < 0.7 ? 1 : 0;
  }

  // Seeds: open sky prefers unsheltered ground; "wood" seeds need shelter >= 0.5.
  const rng = new Rng(snowSeed * 9973 + 17);
  const wOpen = new Float32Array(N);
  const wWood = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    if (!open[i]) continue;
    wOpen[i] = (1 - shelter[i]) ** 2 + 0.03;
    wWood[i] = shelter[i] >= 0.5 ? 1 : 0;
  }
  const seeds = {
    s1: pickSeeds(rng, P.seeds1, wOpen, W, P.r1, P),
    s2: pickSeeds(rng, P.seeds2, wOpen, W, P.r2, P),
    s2w: pickSeeds(rng, P.seeds2w, wWood, W, P.r2w, P),
    s3w: pickSeeds(rng, P.seeds3w, wWood, W, P.r3w, P),
  };
  const D1 = seedField(seeds.s1, W, H);
  const D2 = seedField(seeds.s2, W, H);
  const D2w = seedField(seeds.s2w, W, H);
  const D3w = seedField(seeds.s3w, W, H);

  // blob(): core (d <= 1), a ring of loose pixels out to P.ring, nothing beyond.
  const ringSpan = P.ring - 1;
  const blob = (d, chance, salt, i) => {
    d += rough[i] - 0.25 * (tex[i] - 0.5);
    if (d <= 1) return 2;
    if (d < P.ring && hash3(i, salt, snowSeed) < (chance * (P.ring - d)) / ringSpan) return 1;
    return 0;
  };

  const stage = new Uint8Array(N);
  const part = new Uint8Array(N); // debug: 1 core, 2 loose ring, 3 speck, 4 fill, 5 hole (delayed)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (never[i]) continue;
      const pv = ground.path[i];
      const tr = P.trodden + (valueNoise(x * 0.3, y * 0.3, snowSeed + 40) - 0.5) * 0.12;
      if (pv > tr) {
        stage[i] = hash3(i, 44, snowSeed) < P.troddenSnow ? 4 : 0;
        continue;
      }
      let s = 4;
      let pk = 0;
      const fill3 = shelter[i] < P.shelterFill && pv < P.pathFill && ground.edge[i] < 0.7;
      if (fill3) {
        s = 3;
        pk = 4;
      }
      if (open[i]) {
        const b3 = blob(Math.min(D1[i] / P.grow3, D2[i] / P.grow3b, D3w[i]), P.ringChance, 3, i);
        if (b3) {
          s = 3;
          pk = b3 === 2 ? 1 : 2;
        }
        const b2 = blob(Math.min(D1[i] / P.grow2, D2[i], D2w[i]), P.ringChance, 2, i);
        const sp2 = hash3(i, 22, snowSeed) < P.specks2;
        if (b2 || sp2) {
          s = 2;
          pk = b2 === 2 ? 1 : b2 === 1 ? 2 : 3;
        }
        const b1 = blob(D1[i], P.ringChance1, 1, i);
        const sp1 = hash3(i, 11, snowSeed) < P.specks1;
        if (b1 || sp1) {
          s = 1;
          pk = b1 === 2 ? 1 : b1 === 1 ? 2 : 3;
        }
      }
      // holes: pixels darker than their 3x3 neighbourhood wait one more stage
      if (s <= 3 && b[i] < mean3[i] - 0.5 && hash3(i, 33, snowSeed) < (s === 3 ? P.holes3 : P.holes)) {
        s += 1;
        pk = 5;
      }
      stage[i] = s;
      part[i] = pk;
    }
  }

  // Snow tone: the art's brightness picks one of five tones, so the snow keeps
  // the art's texture. Our grass has 1 px blade highlights, so we soften the
  // brightness a little with its 3x3 mean first (P.toneDetail = 1 keeps it raw).
  const tone = new Uint8Array(N);
  const det = P.toneDetail ?? 0.55;
  for (let i = 0; i < N; i++) {
    const bb = det * b[i] + (1 - det) * mean3[i];
    tone[i] = Math.floor(clamp(((bb - p5) / (p97 - p5)) * 5, 0, 4.999));
  }

  return { stage, tone, part, shelter, open, seeds, fields: { D1, D2, D2w, D3w }, p5, p45, p97, params: P };
}

/** The article's sanity numbers, measured on our own scene. */
export function groundStats(scene, gb) {
  const { W, H, ground } = scene;
  const N = W * H;
  const count = [0, 0, 0, 0, 0];
  let land = 0;
  let openN = 0;
  let open1 = 0;
  let woodN = 0;
  let wood1 = 0;
  let iso = 0;
  let s1 = 0;
  let waterSnow = 0;
  let trodden = 0;
  let troddenClear = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (ground.water[i]) {
        if (gb.stage[i]) waterSnow++;
        continue;
      }
      land++;
      count[gb.stage[i]]++;
      const sheltered = gb.shelter[i] >= 0.5;
      if (sheltered) {
        woodN++;
        if (gb.stage[i] === 1) wood1++;
      } else if (gb.open[i]) {
        openN++;
        if (gb.stage[i] === 1) open1++;
      }
      if (ground.path[i] > gb.params.trodden + 0.06) {
        trodden++;
        if (gb.stage[i] === 0) troddenClear++;
      }
      if (gb.stage[i] === 1) {
        s1++;
        let touch = false;
        for (let dy = -1; dy <= 1 && !touch; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const xx = x + dx;
            const yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
            if (gb.stage[yy * W + xx] === 1) {
              touch = true;
              break;
            }
          }
        }
        if (!touch) iso++;
      }
    }
  }
  const pct = (v, n) => (n ? (100 * v) / n : 0);
  return {
    stageShare: [1, 2, 3, 4].map((s) => pct(count[s], land)),
    neverShare: pct(count[0], land),
    stage1OnOpen: pct(open1, openN),
    stage1UnderTrees: pct(wood1, woodN),
    stage1Isolated: pct(iso, s1),
    waterSnow,
    troddenClear: pct(troddenClear, trodden),
  };
}
