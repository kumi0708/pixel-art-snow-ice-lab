// Generates every image in docs/images from the same code the demo runs: `npm run figures`
import { writeFileSync } from 'node:fs';
import { hex, lum } from '../src/core/color.js';
import { SNOW } from '../src/core/palettes.js';
import { renderFrame } from '../src/core/renderer.js';
import { flakeAt } from '../src/core/snowfall.js';
import { SUMMER, WINTER, stateAt } from '../src/core/timeline.js';
import { STAGE_COLORS, VIEWS, renderView } from '../src/core/views.js';
import { buildWorld } from '../src/core/world.js';
import * as F from './fig-lib.js';
import { encodeGIF } from './gif.js';
import { writeSvgFigures } from './svg-figures.js';

const OUT = new URL('../docs/images/', import.meta.url).pathname;
const only = process.argv[2];
const world = buildWorld({ sceneSeed: 7, snowSeed: 1 });
const { W, H, scene } = world;
const g = scene.ground;
const log = (name, bytes) => console.log(`${name.padEnd(28)} ${(bytes / 1024).toFixed(0).padStart(6)} KB`);
const save = (name, img) => log(name, F.savePNG(img, OUT + name));
const want = (name) => !only || name.startsWith(only);

function frame(st, opts = {}) {
  const b = new Uint8ClampedArray(W * H * 4);
  renderFrame(world, st, b, opts);
  return F.fromRGBA(b, W, H);
}
function view(name, st = stateAt(12)) {
  const b = new Uint8ClampedArray(W * H * 4);
  renderView(world, st, name, b);
  return F.fromRGBA(b, W, H);
}
const noFx = { flakes: false };
const summerAt = (extra = {}) => ({ ...SUMMER, t: 2, ...extra });
const dim = (c, f = 0.32) => {
  const v = lum(c[0], c[1], c[2]) * f;
  return [v * 0.9, v * 0.95, v * 1.15];
};
const CELL_BG = hex('#1c2438');

// 1. hero: one picture, two seasons
if (want('hero')) save('hero_summer_winter.png', F.row([F.scale(frame(summerAt()), 2), F.scale(frame({ ...WINTER, t: 14.2 }), 2)], 8));

// 2. the bake: art vs stage map
if (want('bake')) save('bake_stage_map.png', F.row([F.scale(frame(summerAt(), noFx), 2), F.scale(view('stages'), 2)], 8));

// 3. ground in four stages (ground only: no caps, no ice, light per stage)
if (want('ground')) {
  const K = [0.12, 0.38, 0.62, 0.86];
  const cells = [1, 2, 3, 4].map((s) => F.scale(F.crop(frame(summerAt({ groundStage: s, winter: K[s - 1] }), noFx), 100, 90, 160, 90), 3));
  save('ground_stages.png', F.grid(cells, 2, 8));
}

// 4. anatomy of a cluster: seeds | parts | stage 1 | stage 2, zoomed on one big stage-1 seed
if (want('blob')) {
  // the biggest stage-1 seed whose 40x24 window is open meadow (no sprites, path or water)
  const clear = (s) => {
    let bad = 0;
    for (let y = Math.round(s.y) - 12; y < Math.round(s.y) + 12; y++) {
      for (let x = Math.round(s.x) - 20; x < Math.round(s.x) + 20; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) return false;
        const i = y * W + x;
        if (scene.layer.on[i] || g.water[i] || g.path[i] > 0.05) bad++;
      }
    }
    return bad < 40;
  };
  const s1 = world.ground.seeds.s1.filter(clear).sort((a, b) => b.r / b.sx - a.r / a.sx)[0];
  const cx = Math.round(s1.x) - 20;
  const cy = Math.round(s1.y) - 12;
  const gb = world.ground;
  const parts = frame(summerAt(), noFx);
  for (let i = 0; i < W * H; i++) {
    const x = i % W;
    const y = (i / W) | 0;
    let c = dim(parts.get(x, y), 0.4);
    if (!scene.layer.on[i] && !g.water[i]) {
      const p = gb.part[i];
      const s = gb.stage[i];
      if (p === 5 && s <= 3) c = [255, 90, 110];
      else if (p && p !== 4 && s <= 2) c = F.mix(c, [[0], [255, 255, 255], [127, 224, 255], [255, 216, 74]][p], s === 1 ? 1 : 0.55);
    }
    parts.set(x, y, c);
  }
  const panels = [view('seeds'), parts, frame(summerAt({ groundStage: 1, winter: 0.12 }), noFx), frame(summerAt({ groundStage: 2, winter: 0.38 }), noFx)].map(
    (im) => F.scale(F.crop(im, cx, cy, 40, 24), 8),
  );
  save('blob_anatomy.png', F.row(panels, 8));
}

// 5. shelter and seeds over the whole scene
if (want('shelter')) save('shelter_seeds.png', F.row([F.scale(view('shelter'), 2), F.scale(view('seeds'), 2)], 8));

// 6. tone mapping: art -> brightness -> five tones -> final
if (want('tone')) {
  const bright = new F.Img(W, H);
  for (let i = 0; i < W * H; i++) {
    const v = g.water[i] ? 10 : lum(g.rgb[i * 3], g.rgb[i * 3 + 1], g.rgb[i * 3 + 2]);
    bright.set(i % W, (i / W) | 0, scene.layer.on[i] ? dim([v, v, v], 0.4) : [v, v, v]);
  }
  const region = (im) => F.scale(F.crop(im, 58, 106, 100, 56), 4);
  save('tone_map.png', F.grid([region(frame(summerAt(), noFx)), region(bright), region(view('tones')), region(frame({ ...WINTER, t: 30 }, noFx))], 2, 8));
}

// sprite helpers for the cap figures
const pick = (kind, bx) => scene.items.findIndex((it) => it.kind === kind && it.bx === bx);
function spriteImg(idx, s, mode = 'art', bg = CELL_BG) {
  const sp = scene.items[idx].sprite;
  const cap = world.spriteCaps[idx];
  const img = new F.Img(sp.w + 2, sp.h + 2, bg);
  for (let y = 0; y < sp.h; y++) {
    for (let x = 0; x < sp.w; x++) {
      const li = y * sp.w + x;
      if (!sp.rgba[li * 4 + 3]) continue;
      let c = [sp.rgba[li * 4], sp.rgba[li * 4 + 1], sp.rgba[li * 4 + 2]];
      if (mode === 'art' && cap.stage[li] && cap.stage[li] <= s) c = SNOW[cap.tone[li]];
      if (mode === 'surf') {
        c = dim(c, 0.45);
        if (cap.rank[li] >= 0) c = F.heat(1 - cap.rank[li]);
        if (cap.surf[li]) c = [255, 70, 90];
      }
      if (mode === 'stage') {
        c = dim(c, 0.4);
        if (cap.stage[li]) c = STAGE_COLORS[cap.stage[li]];
      }
      img.set(x + 1, y + 1, c);
    }
  }
  return img;
}

// 7. caps: rows = sprites, columns = summer, stage 1, 2, 3
if (want('caps')) {
  const rows = [pick('oak', 150), pick('pine', 300), pick('birch', 114), pick('cabin', 56)];
  const cw = Math.max(...rows.map((i) => scene.items[i].sprite.w)) + 4;
  const ch = Math.max(...rows.map((i) => scene.items[i].sprite.h)) + 4;
  const cells = [];
  for (const idx of rows) for (const s of [0, 1, 2, 3]) cells.push(F.scale(F.pad(spriteImg(idx, s), cw, ch, CELL_BG), 3));
  save('caps_stages.png', F.grid(cells, 4, 6));

  const surf = [];
  for (const idx of [pick('oak', 150), pick('pine', 300), pick('cabin', 56)]) {
    for (const m of ['art', 'surf', 'stage']) surf.push(F.scale(F.pad(spriteImg(idx, 0, m), cw, ch, CELL_BG), 3));
  }
  save('cap_surfaces.png', F.grid(surf, 3, 6));

  const props = [pick('bush', 92), pick('rock', 64), pick('stump', 124), pick('woodpile', 100), pick('fence', 74), pick('sign', 90), pick('dock', 210), pick('reeds', 182)];
  const colsImgs = props.map((idx) => F.col([F.scale(spriteImg(idx, 0), 3), F.scale(spriteImg(idx, 3), 3)], 6, F.BG));
  save('caps_props.png', F.row(colsImgs, 10));
}

// 8. winter light without snow: k = 0, .25, .5, .75, 1
if (want('winter')) {
  const cells = [0, 0.25, 0.5, 0.75, 1].map((k) => F.scale(F.crop(frame(summerAt({ winter: k }), noFx), 20, 40, 120, 68), 2));
  save('winter_light.png', F.row(cells, 6));
}

// 9. the pond freezing on the real timeline
const POND = [172, 84, 120, 60];
if (want('pond')) {
  const cells = [9.5, 11, 12.5, 13.5, 14.3, 16].map((t) => F.scale(F.crop(frame(stateAt(t), noFx), ...POND), 4));
  save('pond_freeze.png', F.grid(cells, 3, 8));

  const ice = world.ice;
  const base = view('ice', summerAt({ freeze: 0.5 }));
  const cracks = view('ice', summerAt({ freeze: 0 }));
  const snow = view('ice', summerAt({ freeze: 0 }));
  for (let i = 0; i < W * H; i++) {
    if (!g.water[i] || scene.layer.on[i]) continue;
    const x = i % W;
    const y = (i / W) | 0;
    const band = Math.floor(ice.dist[i] / 2) % 2;
    cracks.set(x, y, ice.crack[i] ? F.heat(0.25 + 0.75 * ice.crack[i]) : [28 + band * 8, 40 + band * 8, 64 + band * 10]);
    const s = ice.snowStage[i];
    snow.set(x, y, s ? STAGE_COLORS[s] : [16, 22, 40]);
  }
  save('pond_fields.png', F.row([base, cracks, snow].map((im) => F.scale(F.crop(im, ...POND), 3)), 8));
}

// 10. snowfall: layers in false colour, and their paths over 2.5 s
if (want('snowfall')) {
  const LAYER = [hex('#6f9bff'), hex('#7be3a1'), hex('#ffb454')];
  const bgFrame = () => {
    const im = frame(stateAt(9), { flakes: false, smoke: false });
    for (let i = 0; i < W * H; i++) im.set(i % W, (i / W) | 0, dim(im.get(i % W, (i / W) | 0), 0.42));
    return im;
  };
  const layers = bgFrame();
  for (const f of world.flakes) {
    const p = flakeAt(f, 9, W);
    if (!p) continue;
    const size = p.resting ? 1 : f.size;
    for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) layers.set(Math.floor(p.x) + dx, Math.floor(p.y) + dy, LAYER[f.layer]);
  }
  const paths = bgFrame();
  for (const f of world.flakes) {
    if (f.id % 2) continue;
    for (let t = 8; t < 10.5; t += 0.02) {
      const p = flakeAt(f, t, W);
      if (!p) continue;
      paths.set(Math.floor(p.x), Math.floor(p.y), p.resting ? [255, 255, 255] : F.mix(LAYER[f.layer], [12, 17, 29], 0.25));
    }
  }
  save('snowfall_layers.png', F.row([F.scale(layers, 2), F.scale(paths, 2)], 8));
}

// 11. all debug views
if (want('views')) save('debug_views.png', F.grid(VIEWS.map((v) => view(v, stateAt(12.4))), 4, 6));

// 12. animations
if (want('gif')) {
  const fps = 10;
  const frames = [];
  for (let k = 0; k <= Math.round(world.loopEnd * fps); k++) {
    frames.push({ rgba: F.scale(frame(stateAt(k / fps)), 2).data, delay: 10 });
  }
  frames[frames.length - 1].delay = 120;
  const gif = encodeGIF(frames, W * 2, H * 2);
  writeFileSync(OUT + 'season.gif', gif);
  log('season.gif', gif.length);

  const pf = [];
  for (let t = 6; t <= 16.5; t += 0.08) pf.push({ rgba: F.scale(F.crop(frame(stateAt(t)), ...POND), 3).data, delay: 8 });
  pf[pf.length - 1].delay = 150;
  const pg = encodeGIF(pf, POND[2] * 3, POND[3] * 3);
  writeFileSync(OUT + 'pond.gif', pg);
  log('pond.gif', pg.length);
}

if (want('svg')) for (const [name, bytes] of writeSvgFigures(OUT, world)) log(name, bytes);
