/**
 * Three-layer snowfall. Each flake is a pure function of time, so the
 * timeline can be scrubbed backwards and every frame is reproducible.
 * A flake falls from above the screen to its own landing row, rests there
 * as one pixel for 0.55 s (one in three just vanishes), then falls again
 * from the top, shifted 37 px. After its stop time no new fall starts.
 */
import { Rng, hash3 } from './util.js';

export const SNOW_LAYERS = [
  { count: 150, speed: 24, size: 1, stop: 14.5 }, // far: dim, slow
  { count: 105, speed: 34, size: 1, stop: 15.5 },
  { count: 40, speed: 48, size: 2, stop: 16.2 }, // near: 2 px, fast
];

export const FLAKE_PARAMS = {
  speedJitter: [0.85, 1.15],
  sway: [1.5, 4], // px
  swayHz: [0.3, 0.7],
  drift: 4, // px/s of wind
  shiftPerFall: 37, // px, so a flake never repeats its own column
  rest: 0.55, // s on the ground
  vanish: 1 / 3,
  stopJitter: [-1.5, 0.8],
  landTop: 18, // landing rows run from 18 px down to the bottom
  spawnY: -4,
};

const mod = (a, n) => ((a % n) + n) % n;

export function makeFlakes(seed, W, H, layers = SNOW_LAYERS, F = FLAKE_PARAMS) {
  const rng = new Rng(seed * 131 + 5);
  const flakes = [];
  layers.forEach((L, li) => {
    for (let k = 0; k < L.count; k++) {
      const speed = L.speed * rng.range(F.speedJitter[0], F.speedJitter[1]);
      flakes.push({
        id: flakes.length,
        layer: li,
        size: L.size,
        x0: rng.range(0, W),
        speed,
        amp: rng.range(F.sway[0], F.sway[1]),
        hz: rng.range(F.swayHz[0], F.swayHz[1]),
        phase: rng.range(0, Math.PI * 2),
        landY: rng.int(F.landTop, H - 1),
        // each flake starts above the screen at its own time
        start: (rng.next() * 1.1 * (H + 4)) / speed,
        stop: L.stop + rng.range(F.stopJitter[0], F.stopJitter[1]),
      });
    }
  });
  return flakes;
}

/** Position of a flake at time t, or null when it is not on screen. */
export function flakeAt(f, t, W, F = FLAKE_PARAMS) {
  if (t < f.start) return null;
  const fall = (f.landY - F.spawnY) / f.speed;
  const cycle = fall + F.rest;
  const n = Math.floor((t - f.start) / cycle);
  const tn = f.start + n * cycle;
  if (tn > f.stop) return null;
  const xAt = (time) =>
    mod(f.x0 + n * F.shiftPerFall + F.drift * time + f.amp * Math.sin(2 * Math.PI * f.hz * time + f.phase), W);
  const tau = t - tn;
  if (tau < fall) {
    const y = F.spawnY + f.speed * tau;
    return y < 0 ? null : { x: xAt(t), y, resting: false, n };
  }
  if (hash3(f.id, n, 99) < F.vanish) return null;
  return { x: xAt(tn + fall), y: f.landY, resting: true, n };
}

/** When the very last flake has finished resting. */
export function lastFlakeTime(flakes, F = FLAKE_PARAMS) {
  let end = 0;
  for (const f of flakes) {
    if (f.stop < f.start) continue;
    const cycle = (f.landY - F.spawnY) / f.speed + F.rest;
    const last = Math.floor((f.stop - f.start) / cycle);
    end = Math.max(end, f.start + (last + 1) * cycle);
  }
  return end;
}
