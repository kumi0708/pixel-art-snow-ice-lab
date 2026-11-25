/**
 * "Bake once, switch per frame": everything expensive happens here, once.
 * The renderer afterwards only does lookups and comparisons.
 */
import { bakeCaps } from './bake/capBake.js';
import { bakeGround, groundStats } from './bake/groundBake.js';
import { bakeIce } from './bake/iceBake.js';
import { buildScene } from './scene.js';
import { lastFlakeTime, makeFlakes } from './snowfall.js';

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function buildWorld({ sceneSeed = 7, snowSeed = 1, scene = null } = {}) {
  const t0 = now();
  scene = scene ?? buildScene(sceneSeed);
  const t1 = now();
  const ground = bakeGround(scene, snowSeed);
  const t2 = now();
  const spriteCaps = scene.items.map((it, k) => bakeCaps(it.sprite, snowSeed * 977 + k * 13));
  const N = scene.W * scene.H;
  const caps = { stage: new Uint8Array(N), tone: new Uint8Array(N) };
  for (let i = 0; i < N; i++) {
    const it = scene.layer.item[i];
    if (it < 0) continue;
    const li = scene.layer.local[i];
    caps.stage[i] = spriteCaps[it].stage[li];
    caps.tone[i] = spriteCaps[it].tone[li];
  }
  const t3 = now();
  const ice = bakeIce(scene, snowSeed);
  const t4 = now();
  const flakes = makeFlakes(snowSeed, scene.W, scene.H);
  const loopEnd = Math.ceil((lastFlakeTime(flakes) + 1.2) * 10) / 10;
  return {
    W: scene.W,
    H: scene.H,
    sceneSeed: scene.seed,
    snowSeed,
    scene,
    ground,
    spriteCaps,
    caps,
    ice,
    flakes,
    loopEnd,
    ms: { scene: t1 - t0, ground: t2 - t1, caps: t3 - t2, ice: t4 - t3 },
    stats: groundStats(scene, ground),
  };
}
