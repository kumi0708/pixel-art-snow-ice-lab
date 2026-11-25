/**
 * Per-frame composite. No blending between snow stages anywhere: a pixel
 * is either its (graded) art or one of the five snow tones.
 *   sprites : cap stage <= capStage ? snow tone : grade(art, 0.8k)
 *   water   : dist < front ? ice (snow / crack / rim / glare / tone) : live water
 *   ground  : stage <= groundStage ? snow tone : grade(art, k)
 *   then    : blue shadow multiply, chimney smoke, falling flakes
 */
import { TAG } from './art/painter.js';
import { bayer, grade, shadowMultiply } from './color.js';
import { FLAKE, ICE, P, SNOW } from './palettes.js';
import { flakeAt } from './snowfall.js';
import { hash3 } from './util.js';

const WATER = P.water;
const SMOKE = P.smoke;
const mod = (a, n) => ((a % n) + n) % n;

function setC(out, o, c) {
  out[o] = c[0];
  out[o + 1] = c[1];
  out[o + 2] = c[2];
}

/**
 * Live water = still water + short horizontal ripple dashes that appear and
 * fade in a staggered grid of 6x3 cells (drifting with the wind), plus a
 * flickering shore line. The ice never reads this: it uses the still copy.
 */
function liveWater(g, i, x, y, d, t, out, o) {
  let c = null;
  if (d > 1.5) {
    const row = Math.floor(y / 3);
    const sx = x + row * 3 + Math.floor(t * 1.5);
    const cx = Math.floor(sx / 6);
    const life = t * 0.7 + hash3(cx, row, 71) * 7;
    const n = Math.floor(life);
    if (life - n < 0.5 && y % 3 === 1 && hash3(cx, row, n) < 0.3) {
      const len = 2 + Math.floor(hash3(cx, row, n + 5) * 2);
      const start = Math.floor(hash3(cx, row, n + 9) * (6 - len));
      const lx = sx - cx * 6;
      if (lx >= start && lx < start + len) c = WATER[d > 4 ? 6 : 7];
    }
  } else if (hash3(x, y, Math.floor(t * 2.5)) < 0.35) c = WATER[7];
  if (c) setC(out, o, c);
  else {
    out[o] = g.still[i * 3];
    out[o + 1] = g.still[i * 3 + 1];
    out[o + 2] = g.still[i * 3 + 2];
  }
}

export function renderFrame(world, st, out, opts = {}) {
  const { W, H, scene, ground: gb, caps, ice } = world;
  const g = scene.ground;
  const L = scene.layer;
  const k = st.winter;
  const ks = 0.8 * k;
  const [mr, mg, mb] = shadowMultiply(k);
  const front = st.freeze * (ice.maxD + ice.params.frontPad);
  const crackLevel = (st.freeze - ice.params.crackFrom) / (1 - ice.params.crackFrom);
  const t = st.t;
  for (let y = 0, i = 0; y < H; y++) {
    for (let x = 0; x < W; x++, i++) {
      const o = i * 4;
      out[o + 3] = 255;
      if (L.on[i]) {
        const cs = caps.stage[i];
        if (cs && cs <= st.capStage) setC(out, o, SNOW[caps.tone[i]]);
        else if ((L.tag[i] & 15) === TAG.GLOW) {
          out[o] = L.rgb[i * 3];
          out[o + 1] = L.rgb[i * 3 + 1];
          out[o + 2] = L.rgb[i * 3 + 2];
        } else grade(L.rgb[i * 3], L.rgb[i * 3 + 1], L.rgb[i * 3 + 2], ks, out, o);
        continue;
      }
      if (g.water[i]) {
        const d = ice.dist[i];
        if (d < front) {
          const ss = ice.snowStage[i];
          if (ss && ss <= st.iceSnowStage) setC(out, o, SNOW[ice.iceIdx[i] + 1]);
          else if (ice.crack[i] && ice.crack[i] <= crackLevel) setC(out, o, ICE[0]);
          else if (d > front - 1.2) setC(out, o, ICE[4]);
          else if (ice.glare[i]) setC(out, o, ICE[Math.min(4, ice.iceIdx[i] + 1)]);
          else setC(out, o, ICE[ice.iceIdx[i]]);
        } else {
          liveWater(g, i, x, y, d, t, out, o);
          if (k > 0) grade(out[o], out[o + 1], out[o + 2], k, out, o);
        }
      } else {
        const s = gb.stage[i];
        if (s && s <= st.groundStage) setC(out, o, SNOW[gb.tone[i]]);
        else grade(g.rgb[i * 3], g.rgb[i * 3 + 1], g.rgb[i * 3 + 2], k, out, o);
      }
      if (scene.shadow[i]) {
        out[o] *= mr;
        out[o + 1] *= mg;
        out[o + 2] *= mb;
      }
    }
  }
  if (opts.smoke !== false) drawSmoke(world, t, out);
  if (opts.flakes !== false) drawFlakes(world, t, out);
}

/** Chimney smoke: dithered puffs that rise, drift with the wind and thin out. */
export function drawSmoke(world, time, out) {
  const s = world.scene.smoke;
  if (!s) return;
  const { W, H } = world;
  const t = time + 30;
  const period = 0.45;
  const count = 13;
  const life = period * count;
  const puffs = [];
  for (let j = 0; j < count; j++) puffs.push([mod(t - j * period, life), j]);
  puffs.sort((a, b) => b[0] - a[0]);
  for (const [age, j] of puffs) {
    const a = age / life;
    const cx = s.x + age * 3.6 + a * a * 10 + Math.sin(age * 1.3 + j * 2.1) * 1.4 * a;
    const cy = s.y - age * 5.5;
    const r = 1.8 + a * 4.2;
    const dens = 1.5 * (1 - a) ** 1.1;
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      if (y < 0 || y >= H) continue;
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        if (x < 0 || x >= W) continue;
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const dd = (dx * dx + dy * dy) / (r * r);
        if (dd > 1 || bayer(x, y) > dens * (1.15 - dd)) continue;
        setC(out, (y * W + x) * 4, SMOKE[dx + dy < -r * 0.35 ? 2 : dd > 0.55 ? 0 : 1]);
      }
    }
  }
}

export function drawFlakes(world, t, out, colors = FLAKE) {
  const { W, H } = world;
  for (const f of world.flakes) {
    const p = flakeAt(f, t, W);
    if (!p) continue;
    const c = colors[f.layer];
    const x = Math.floor(p.x);
    const y = Math.floor(p.y);
    const size = p.resting ? 1 : f.size;
    for (let dy = 0; dy < size; dy++) {
      const yy = y + dy;
      if (yy < 0 || yy >= H) continue;
      for (let dx = 0; dx < size; dx++) setC(out, (yy * W + mod(x + dx, W)) * 4, c);
    }
  }
}
