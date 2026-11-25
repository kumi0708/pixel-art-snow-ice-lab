import { H, W, makeGround } from './art/ground.js';
import { TAG } from './art/painter.js';
import { makeCabin } from './art/cabin.js';
import { makeDock, makeFence, makeReeds, makeRock, makeSign, makeStump, makeTuft, makeWoodpile } from './art/props.js';
import { makeBirch, makeBush, makeOak, makePine } from './art/trees.js';
import { Rng, hash3 } from './util.js';

/** Hand-placed props: [kind, baseX, baseY, options]. The base point is where the sprite touches the ground. */
const LAYOUT = [
  ['cabin', 56, 80],
  ['woodpile', 100, 82],
  ['fence', 22, 101, { posts: 5 }],
  ['fence', 74, 96, { posts: 4 }],
  ['stump', 124, 106],
  ['oak', 150, 72, { s: 1.0 }],
  ['birch', 114, 64, { s: 0.95 }],
  ['birch', 174, 84, { s: 0.9 }],
  ['pine', 300, 62, { s: 1.0 }],
  ['birch', 292, 94, { s: 1.0 }],
  ['oak', 16, 150, { s: 0.95 }],
  ['birch', 26, 181, { s: 1.05 }],
  ['oak', 302, 181, { s: 1.1 }],
  ['pine', 166, 183, { s: 1.0 }],
  ['bush', 92, 168, { berries: true }],
  ['bush', 46, 128],
  ['bush', 190, 170],
  ['bush', 240, 164, { berries: true }],
  ['bush', 310, 131],
  ['bush', 136, 97],
  ['bush', 80, 113, { s: 0.85 }],
  ['rock', 64, 151, { size: 8, moss: true }],
  ['rock', 140, 167, { size: 7 }],
  ['rock', 56, 178, { size: 9, moss: true }],
  ['rock', 272, 155, { size: 6 }],
  ['rock', 250, 111, { size: 8, moss: true }],
  ['rock', 263, 118, { size: 5 }],
  ['rock', 214, 102, { size: 6 }],
  ['reeds', 182, 121],
  ['reeds', 276, 103],
  ['reeds', 268, 140],
  ['reeds', 196, 98],
  ['sign', 90, 142],
  ['dock', 210, 141],
];

function make(kind, seed, a = {}) {
  switch (kind) {
    case 'oak':
      return makeOak(seed, a.s ?? 1);
    case 'birch':
      return makeBirch(seed, a.s ?? 1);
    case 'pine':
      return makePine(seed, a.s ?? 1);
    case 'bush':
      return makeBush(seed, a.s ?? 1, a);
    case 'rock':
      return makeRock(seed, a.size ?? 8, a);
    case 'tuft':
      return makeTuft(seed);
    case 'reeds':
      return makeReeds(seed);
    case 'stump':
      return makeStump(seed);
    case 'woodpile':
      return makeWoodpile(seed);
    case 'sign':
      return makeSign(seed);
    case 'fence':
      return makeFence(seed, a.posts ?? 5);
    case 'dock':
      return makeDock(seed);
    case 'cabin':
      return makeCabin(seed);
    default:
      throw new Error(`unknown sprite ${kind}`);
  }
}

/**
 * Builds the summer scene: ground art plus ~120 sprites, sorted by their
 * base y and flattened into one screen-space layer. Every layer pixel keeps
 * a pointer back to (sprite, local pixel), so per-sprite bakes can be
 * looked up in screen space later.
 */
export function buildScene(seed = 7) {
  const ground = makeGround(seed);
  const rng = new Rng(seed * 7 + 1);
  const items = [];
  const add = (kind, x, y, a = {}) => {
    const sprite = make(kind, seed * 1000 + items.length * 17 + 3, a);
    items.push({ kind, sprite, x: Math.round(x - sprite.ax), y: Math.round(y - sprite.ay), bx: x, by: y });
  };

  // the dark woods: two staggered rows of trees cut off by the top edge
  for (let row = 0; row < 2; row++) {
    for (let k = 0; k < 21; k++) {
      const x = -14 + k * 17 + (row ? 8 : 0) + rng.range(-4, 4);
      const y = row ? rng.range(3, 12) : rng.range(16, 30);
      const r = rng.next();
      add(r < 0.55 ? 'pine' : r < 0.85 ? 'oak' : 'birch', x, y, { s: rng.range(0.85, 1.1) });
    }
  }
  for (const [kind, x, y, a] of LAYOUT) add(kind, x, y, a);

  // grass tufts on open meadow
  for (let tries = 0, placed = 0; placed < 48 && tries < 4000; tries++) {
    const x = Math.round(rng.range(4, W - 4));
    const y = Math.round(rng.range(44, H - 1));
    const i = y * W + x;
    if (ground.kind[i] !== 0 || ground.shoreDist[i] < 4) continue;
    add('tuft', x, y);
    placed++;
  }

  items.sort((a, b) => a.by - b.by || a.bx - b.bx);

  const N = W * H;
  const layer = {
    rgb: new Uint8ClampedArray(N * 3),
    on: new Uint8Array(N),
    tag: new Uint8Array(N),
    item: new Int16Array(N).fill(-1),
    local: new Int32Array(N).fill(-1),
  };
  const canopy = new Float32Array(N);
  const shadow = new Uint8Array(N);
  let smoke = null;

  items.forEach((it, idx) => {
    const s = it.sprite;
    if (s.shadow) {
      const { dx, dy, rx, ry } = s.shadow;
      const cx = it.bx + dx;
      const cy = it.by + dy;
      for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
        for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2;
          if (d < 1 + (hash3(x, y, idx) - 0.5) * 0.25) shadow[y * W + x] = 1;
        }
      }
    }
    if (s.smoke) smoke = { x: it.x + s.smoke.x, y: it.y + s.smoke.y };
    for (let sy = 0; sy < s.h; sy++) {
      const wy = it.y + sy;
      if (wy < 0 || wy >= H) continue;
      for (let sx = 0; sx < s.w; sx++) {
        const wx = it.x + sx;
        if (wx < 0 || wx >= W) continue;
        const li = sy * s.w + sx;
        if (s.rgba[li * 4 + 3] === 0) continue;
        const i = wy * W + wx;
        layer.rgb[i * 3] = s.rgba[li * 4];
        layer.rgb[i * 3 + 1] = s.rgba[li * 4 + 1];
        layer.rgb[i * 3 + 2] = s.rgba[li * 4 + 2];
        layer.on[i] = 1;
        layer.tag[i] = s.tag[li];
        layer.item[i] = idx;
        layer.local[i] = li;
        if (s.canopy && (s.tag[li] & 15) === TAG.LEAF) canopy[i] = 1;
      }
    }
  });

  return { W, H, seed, ground, items, layer, canopy, shadow, smoke };
}
