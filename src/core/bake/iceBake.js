/**
 * Pond ice bake: runs once at load, from the STILL water copy (live ripples
 * would keep moving under the ice).
 * - distance to shore per water pixel -> the freeze front
 * - ice tone = water tone + 1 (one step lighter)
 * - two diagonal glare streaks every 46 px
 * - five seeded cracks that grow during the last 20% of the freeze
 * - snow-on-ice rank: drifts start near the shore
 */
import { lum } from '../color.js';
import { Rng, clamp, hash3 } from '../util.js';
import { boxBlur, percentile, smoothNoise } from './fields.js';

export const ICE_PARAMS = {
  frontPad: 3, // front = freeze * (maxDist + 3)
  glarePeriod: 46,
  glareSlope: 1.4,
  cracks: 5,
  crackMinDist: 5,
  crackSteps: [12, 25],
  crackTurn: 0.6,
  branchChance: 0.12,
  branchSteps: [3, 6],
  branchAngle: 1.1,
  crackFrom: 0.8, // cracks grow while freeze goes 0.8 -> 1.0
  snowSplit: [0.15, 0.42, 0.68], // snow-on-ice stages 1/2/3 cover 15% / 42% / 68% of the ice
};

const mod = (a, n) => ((a % n) + n) % n;

export function bakeIce(scene, seed, P = ICE_PARAMS) {
  const { W, H, ground } = scene;
  const N = W * H;
  const water = ground.water;
  const dist = new Float32Array(N);
  let maxD = 0;
  const b = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    if (!water[i]) continue;
    dist[i] = ground.shoreDist[i];
    if (dist[i] > maxD) maxD = dist[i];
    b[i] = lum(ground.still[i * 3], ground.still[i * 3 + 1], ground.still[i * 3 + 2]);
  }
  const lo = percentile(b, water, 0.05);
  const hi = percentile(b, water, 0.95);

  const iceIdx = new Uint8Array(N);
  const glare = new Uint8Array(N);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!water[i]) continue;
      // one step lighter than the water tone. Tone 0 is kept for cracks and
      // tone 4 for the rim and glare, so the body of the ice uses tones 1..3.
      const wi = Math.floor(clamp(((b[i] - lo) / Math.max(1, hi - lo)) * 5, 0, 4.999));
      iceIdx[i] = clamp(wi + 1, 1, 3);
      const g = x - P.glareSlope * y;
      if (dist[i] > 3 && (mod(g, P.glarePeriod) < 1.5 || mod(g + 5, P.glarePeriod) < 0.8)) glare[i] = 1;
    }
  }

  // cracks: random walks of (cos a, 0.5 sin a) - squashed for the top-down view
  const rng = new Rng(seed * 31 + 7);
  const crack = new Float32Array(N);
  const starts = [];
  for (let i = 0; i < N; i++) if (water[i] && dist[i] > P.crackMinDist) starts.push(i);
  const crackPaths = [];
  for (let c = 0; c < P.cracks && starts.length; c++) {
    const s = starts[Math.floor(rng.next() * starts.length)];
    const pts = [];
    const walk = (x, y, a, steps, canBranch) => {
      for (let k = 0; k < steps; k++) {
        x += Math.cos(a);
        y += 0.5 * Math.sin(a);
        a += rng.range(-P.crackTurn, P.crackTurn);
        const px = Math.round(x);
        const py = Math.round(y);
        if (px < 0 || py < 0 || px >= W || py >= H) return;
        const i = py * W + px;
        if (!water[i] || dist[i] < 1.5) return;
        if (pts[pts.length - 1] !== i) pts.push(i);
        if (canBranch && rng.chance(P.branchChance)) {
          walk(x, y, a + (rng.chance(0.5) ? 1 : -1) * P.branchAngle, rng.int(P.branchSteps[0], P.branchSteps[1]), false);
        }
      }
    };
    walk(s % W, Math.floor(s / W), rng.range(0, Math.PI * 2), rng.int(P.crackSteps[0], P.crackSteps[1]), true);
    const n = pts.length;
    pts.forEach((i, k) => {
      const order = (k + 1) / n; // pixel k of n shows when (freeze - 0.8) / 0.2 >= (k + 1) / n
      crack[i] = crack[i] ? Math.min(crack[i], order) : order;
    });
    crackPaths.push(pts);
  }

  // snow on ice: rank = 0.55 * d / maxD + 0.40 * smooth7x7 + 0.10 * random
  const sm = boxBlur(smoothNoise(W, H, seed + 61, 0), W, H, 3);
  let smin = Infinity;
  let smax = -Infinity;
  for (let i = 0; i < N; i++) {
    if (!water[i]) continue;
    smin = Math.min(smin, sm[i]);
    smax = Math.max(smax, sm[i]);
  }
  const ranks = [];
  for (let i = 0; i < N; i++) {
    if (!water[i]) continue;
    const s7 = (sm[i] - smin) / Math.max(1e-6, smax - smin);
    ranks.push([0.55 * (dist[i] / maxD) + 0.4 * s7 + 0.1 * hash3(i, 5, seed), i]);
  }
  ranks.sort((a, c) => a[0] - c[0]);
  const snowStage = new Uint8Array(N);
  ranks.forEach(([, i], k) => {
    const q = k / ranks.length;
    snowStage[i] = q < P.snowSplit[0] ? 1 : q < P.snowSplit[1] ? 2 : q < P.snowSplit[2] ? 3 : 0;
  });

  return { dist, maxD, iceIdx, glare, crack, crackPaths, snowStage, params: P };
}

/** Share of water pixels that are ice at a given freeze level. */
export function iceCoverage(ice, water, freeze) {
  const front = freeze * (ice.maxD + ice.params.frontPad);
  let n = 0;
  let f = 0;
  for (let i = 0; i < water.length; i++) {
    if (!water[i]) continue;
    n++;
    if (ice.dist[i] < front) f++;
  }
  return n ? f / n : 0;
}
