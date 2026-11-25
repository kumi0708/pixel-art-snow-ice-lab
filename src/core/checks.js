/**
 * The article's "check that it works" list, as executable checks.
 * Shared by `npm test` (test/checklist.test.js) and the web UI panel.
 */
import { SHADOW_SUMMER } from './color.js';
import { iceCoverage } from './bake/iceBake.js';
import { renderFrame } from './renderer.js';
import { flakeAt } from './snowfall.js';
import { SUMMER, TIMING, stateAt } from './timeline.js';

function visibleFlakes(world, t) {
  let n = 0;
  for (const f of world.flakes) {
    const p = flakeAt(f, t, world.W);
    if (p && p.y >= 0 && p.y < world.H) n++;
  }
  return n;
}

export function runChecklist(world) {
  const { W, H, scene, ground: gb, ice, stats } = world;
  const N = W * H;
  const g = scene.ground;
  const L = scene.layer;
  const out = [];
  const add = (id, ok, value) => out.push({ id, ok, value });

  // 1. stage 0 + winter 0 renders the original art (water is live, so it is checked for "no ice" instead)
  const frame = new Uint8ClampedArray(N * 4);
  renderFrame(world, SUMMER, frame, { flakes: false, smoke: false });
  let diff = 0;
  for (let i = 0; i < N; i++) {
    if (!L.on[i] && g.water[i]) continue;
    let e;
    if (L.on[i]) e = [L.rgb[i * 3], L.rgb[i * 3 + 1], L.rgb[i * 3 + 2]];
    else {
      const m = scene.shadow[i] ? SHADOW_SUMMER : [1, 1, 1];
      e = [0, 1, 2].map((c) => Math.round(g.rgb[i * 3 + c] * m[c]));
    }
    for (let c = 0; c < 3; c++) if (Math.abs(frame[i * 4 + c] - e[c]) > 1) diff++;
  }
  add('original', diff === 0, `${diff} px differ`);

  // 2. stage 1 stays under 3% of the ground, and most of it is clustered
  add('stage1Share', stats.stageShare[0] < 3, `${stats.stageShare[0].toFixed(2)} %`);
  add('stage1Touch', stats.stage1Isolated < 50, `${(100 - stats.stage1Isolated).toFixed(1)} % touch`);

  // 3. water never gets ground snow; trodden line at least 90% clear
  add('waterNoSnow', stats.waterSnow === 0, `${stats.waterSnow} px`);
  add('trodden', stats.troddenClear >= 90, `${stats.troddenClear.toFixed(1)} % clear`);

  // 4. every stage switches in a single 60 fps frame (a step of exactly one)
  const dt = 1 / 60;
  let steps = 0;
  let bad = 0;
  const tracks = [
    ['capStage', TIMING.capTimes],
    ['groundStage', TIMING.groundTimes],
    ['iceSnowStage', TIMING.iceSnowTimes],
  ];
  for (const [key, times] of tracks) {
    for (const T of times) {
      steps++;
      const a = stateAt(T - dt)[key];
      const b = stateAt(T)[key];
      const c = stateAt(T + dt)[key];
      if (b - a !== 1 || c !== b) bad++;
    }
  }
  add('singleFrame', bad === 0, `${steps - bad}/${steps} steps`);

  // 5. the freeze front
  const c0 = iceCoverage(ice, g.water, 0);
  const c1 = iceCoverage(ice, g.water, 1);
  const ch = iceCoverage(ice, g.water, 0.5);
  let deepest = -1;
  for (let i = 0; i < N; i++) if (g.water[i] && (deepest < 0 || ice.dist[i] > ice.dist[deepest])) deepest = i;
  const middleOpen = ice.dist[deepest] >= 0.5 * (ice.maxD + ice.params.frontPad);
  add('freeze0', c0 === 0, `${(c0 * 100).toFixed(0)} % ice`);
  add('freeze1', c1 === 1, `${(c1 * 100).toFixed(0)} % ice`);
  add('freezeHalf', middleOpen && ch > 0.6 && ch < 0.97, `${(ch * 100).toFixed(0)} % ice, middle open`);

  // 6. snowfall: nothing on the first frame, flakes rest where they land, clean loop point
  add('noFlakeAt0', visibleFlakes(world, 0) === 0, `${visibleFlakes(world, 0)} flakes`);
  let restBad = 0;
  let restChecked = 0;
  for (const f of world.flakes.slice(0, 60)) {
    for (let t = 0; t < 12 && restChecked < 400; t += 0.05) {
      const p = flakeAt(f, t, W);
      if (!p || !p.resting) continue;
      const q = flakeAt(f, t + 0.02, W);
      restChecked++;
      if (q && q.n === p.n && (q.x !== p.x || q.y !== p.y)) restBad++;
    }
  }
  add('flakesRest', restBad === 0 && restChecked > 0, `${restChecked} samples`);
  add('flakesEarly', visibleFlakes(world, 0.3) > 0, `${visibleFlakes(world, 0.3)} flakes at 0.3 s`);
  add('loopClean', visibleFlakes(world, world.loopEnd) === 0, `0 flakes at ${world.loopEnd} s`);
  return out;
}
