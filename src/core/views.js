/**
 * Debug views of the baked data. Same 320x180 output as the final render,
 * used by the web UI and by tools/render-figures.js.
 */
import { hex } from './color.js';
import { ICE, SNOW } from './palettes.js';
import { renderFrame } from './renderer.js';
import { SUMMER } from './timeline.js';

export const VIEWS = ['final', 'stages', 'parts', 'shelter', 'seeds', 'tones', 'caps', 'ice'];

export const STAGE_COLORS = ['#07090d', '#ffffff', '#a9d6ff', '#4f86d9', '#1f2f6b'].map(hex);
export const TRODDEN = hex('#5a3d28');
export const PART_COLORS = {
  1: hex('#ffffff'), // core
  2: hex('#7fe0ff'), // loose ring pixel
  3: hex('#ffd84a'), // lone speck
  4: hex('#4f86d9'), // stage-3 fill (shelter < 0.45 and path < 0.55)
  5: hex('#ff5a6e'), // hole: darker than neighbours, waits one stage
};
export const SEED_COLORS = { s1: hex('#ffffff'), s2: hex('#5fe3ff'), s2w: hex('#ffa53d'), s3w: hex('#ff5bd2') };

const put = (out, i, c, a = 1, base = null) => {
  const o = i * 4;
  if (a >= 1 || !base) {
    out[o] = c[0];
    out[o + 1] = c[1];
    out[o + 2] = c[2];
  } else {
    out[o] = base[o] + (c[0] - base[o]) * a;
    out[o + 1] = base[o + 1] + (c[1] - base[o + 1]) * a;
    out[o + 2] = base[o + 2] + (c[2] - base[o + 2]) * a;
  }
  out[o + 3] = 255;
};

/** Summer art, darkened and desaturated so overlays read clearly. */
function dimmed(world, out, f = 0.35) {
  renderFrame(world, SUMMER, out, { flakes: false, smoke: false });
  for (let i = 0; i < world.W * world.H; i++) {
    const o = i * 4;
    const g = (out[o] * 0.3 + out[o + 1] * 0.59 + out[o + 2] * 0.11) * f;
    out[o] = g * 0.9;
    out[o + 1] = g * 0.95;
    out[o + 2] = g * 1.15;
  }
}

const shelterRamp = (v) => [242 - 205 * v, 230 - 205 * v, 200 - 128 * v];

export function renderView(world, st, view, out) {
  const { W, H, scene, ground: gb, caps, ice } = world;
  const N = W * H;
  const g = scene.ground;
  const L = scene.layer;
  if (view === 'final') return renderFrame(world, st, out);

  if (view === 'stages') {
    dimmed(world, out, 0.3);
    for (let i = 0; i < N; i++) {
      if (L.on[i]) {
        if (caps.stage[i]) put(out, i, STAGE_COLORS[caps.stage[i]]);
        continue;
      }
      if (g.water[i]) put(out, i, STAGE_COLORS[0]);
      else if (!gb.stage[i]) put(out, i, TRODDEN);
      else put(out, i, STAGE_COLORS[gb.stage[i]]);
    }
    return;
  }

  if (view === 'parts') {
    dimmed(world, out, 0.45);
    const base = out.slice();
    for (let i = 0; i < N; i++) {
      if (L.on[i] || g.water[i]) continue;
      const p = gb.part[i];
      const s = gb.stage[i];
      if (!p || s > 3) continue;
      put(out, i, PART_COLORS[p], s === 1 ? 1 : s === 2 ? 0.75 : 0.45, base);
    }
    return;
  }

  if (view === 'shelter') {
    for (let i = 0; i < N; i++) put(out, i, g.water[i] ? [10, 14, 22] : shelterRamp(gb.shelter[i]));
    for (let i = 0; i < N; i++) if (L.on[i]) put(out, i, [40, 46, 60], 0.55, out);
    return;
  }

  if (view === 'seeds') {
    dimmed(world, out, 0.4);
    const base = out.slice();
    const { D1, D2, D2w, D3w } = gb.fields;
    for (let i = 0; i < N; i++) {
      if (L.on[i] || g.water[i]) continue;
      const sets = [
        [D3w[i], SEED_COLORS.s3w],
        [D2w[i], SEED_COLORS.s2w],
        [D2[i], SEED_COLORS.s2],
        [D1[i], SEED_COLORS.s1],
      ];
      for (const [d, c] of sets) {
        if (d <= 1) put(out, i, c, 0.85, base);
        else if (d < 1.9) put(out, i, c, 0.22, base);
      }
    }
    return;
  }

  if (view === 'tones') {
    dimmed(world, out, 0.5);
    for (let i = 0; i < N; i++) {
      if (L.on[i]) {
        if (caps.stage[i]) put(out, i, SNOW[caps.tone[i]]);
      } else if (g.water[i]) put(out, i, ICE[ice.iceIdx[i]]);
      else put(out, i, SNOW[gb.tone[i]]);
    }
    return;
  }

  if (view === 'caps') {
    dimmed(world, out, 0.4);
    for (let i = 0; i < N; i++) {
      if (!L.on[i]) continue;
      const it = L.item[i];
      const li = L.local[i];
      const sc = world.spriteCaps[it];
      if (sc.surf[li]) put(out, i, [255, 70, 90]);
      else if (caps.stage[i]) put(out, i, STAGE_COLORS[caps.stage[i]]);
    }
    return;
  }

  if (view === 'ice') {
    dimmed(world, out, 0.35);
    const front = st.freeze * (ice.maxD + ice.params.frontPad);
    const crackLevel = (st.freeze - ice.params.crackFrom) / (1 - ice.params.crackFrom);
    for (let i = 0; i < N; i++) {
      if (!g.water[i] || L.on[i]) continue;
      const d = ice.dist[i];
      const band = Math.floor(d / 2) % 2;
      const v = 1 - d / (ice.maxD + 1);
      let c = [30 + 60 * v + band * 18, 60 + 120 * v + band * 18, 110 + 120 * v + band * 18];
      if (d < front) c = [c[0] * 0.55 + 90, c[1] * 0.55 + 105, c[2] * 0.55 + 110];
      if (Math.abs(d - front) < 0.6 && front > 0) c = [255, 255, 255];
      if (ice.glare[i]) c = [255, 226, 120];
      if (ice.crack[i]) c = ice.crack[i] <= Math.max(0, crackLevel) ? [255, 70, 90] : [150, 50, 70];
      put(out, i, c);
    }
    return;
  }
  renderFrame(world, st, out);
}
