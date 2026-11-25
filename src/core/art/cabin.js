import { P } from '../palettes.js';
import { hash3 } from '../util.js';
import { Painter, TAG } from './painter.js';

/**
 * Log cabin seen from the front-top (3/4 view).
 * - Roof: five shingle rows. Each row has a lit top edge under the dark
 *   bottom of the row above, so every row becomes its own snow surface.
 * - Walls, door, eave board: TAG.WALL -> never capped (vertical surfaces).
 * - Window and lantern: TAG.GLOW -> emissive, untouched by the winter grade.
 * - Flower box: TAG.LEDGE + flowers on top -> a small cap of its own.
 */
export function makeCabin(seed) {
  const w = 66;
  const h = 55;
  const p = new Painter(w, h);
  const roofTop = 8;
  const roofBot = 28;
  const wallTop = 30;
  const wallBot = 50;
  const wallL = 5;
  const wallR = 60;

  for (let y = wallTop; y <= wallBot; y++) {
    const row = (y - wallTop) % 3;
    for (let x = wallL; x <= wallR; x++) {
      let tone = row === 0 ? 4 : row === 1 ? 3 : 1;
      if (hash3(x >> 1, y, seed) < 0.12) tone -= 1;
      if (x < wallL + 2 || x > wallR - 2) tone -= 1;
      if (y < wallTop + 3) tone -= y === wallTop ? 2 : 1;
      p.put(x, y, P.log, tone, TAG.WALL);
    }
  }
  for (let k = 0; k < 7; k++) {
    const cy = wallTop + 1 + k * 3;
    for (const cx of [wallL - 1, wallR + 1]) {
      p.put(cx, cy, P.logEnd, 2, TAG.WALL);
      p.put(cx - 1, cy, P.logEnd, 3, TAG.WALL);
      p.put(cx, cy - 1, P.logEnd, 3, TAG.WALL);
      p.put(cx + 1, cy, P.logEnd, 1, TAG.WALL);
      p.put(cx, cy + 1, P.logEnd, 0, TAG.WALL);
    }
  }

  const dL = 14;
  const dR = 24;
  const dT = 36;
  for (let y = dT; y <= wallBot; y++) {
    for (let x = dL; x <= dR; x++) {
      let tone;
      if (x === dL || x === dR || y === dT) tone = 0;
      else if ((x - dL) % 4 === 0) tone = 1;
      else tone = x < dL + 4 ? 4 : 3;
      if (y < dT + 3 && tone > 1) tone -= 1;
      p.put(x, y, P.wood, tone, TAG.WALL);
    }
  }
  p.put(dR - 2, 44, P.glow, 1, TAG.WALL);
  p.put(dR - 2, 45, P.wood, 0, TAG.WALL);

  const wL = 36;
  const wR = 49;
  const wT = 34;
  const wB = 43;
  const midX = Math.round((wL + wR) / 2);
  const midY = Math.round((wT + wB) / 2);
  for (let y = wT; y <= wB; y++) {
    for (let x = wL; x <= wR; x++) {
      const frame = x === wL || x === wR || y === wT || y === wB;
      if (frame) {
        p.put(x, y, P.wood, y === wT ? 2 : x === wL ? 3 : 1, TAG.WALL);
      } else if (x === midX || y === midY) {
        p.put(x, y, P.wood, 2, TAG.WALL);
      } else {
        const t = (x - wL) / (wR - wL) + (y - wT) / (wB - wT);
        let tone = t < 0.55 ? 4 : t < 1.1 ? 3 : t < 1.6 ? 2 : 1;
        if ((x === wL + 1 || y === wT + 1) && tone > 2) tone = 4;
        p.put(x, y, P.glow, tone, TAG.GLOW);
      }
    }
  }
  for (let x = wL - 1; x <= wR + 1; x++) {
    p.put(x, wB + 2, P.wood, 4, TAG.LEDGE);
    p.put(x, wB + 3, P.wood, 3, TAG.LEDGE);
    p.put(x, wB + 4, P.wood, 1, TAG.LEDGE);
    const fl = hash3(x, seed, 4);
    if (fl < 0.55) {
      const col = fl < 0.2 ? 2 : fl < 0.35 ? 4 : fl < 0.45 ? 1 : 0;
      p.put(x, wB + 1, P.flower, col, TAG.LEAF);
    } else {
      p.put(x, wB + 1, P.bush, fl < 0.8 ? 5 : 4, TAG.LEAF);
    }
  }

  for (let y = 38; y <= 42; y++) {
    for (let x = 27; x <= 29; x++) {
      const edge = x === 27 || x === 29 || y === 38 || y === 42;
      if (edge) p.put(x, y, P.metal, y === 38 ? 2 : 1, TAG.WALL);
      else p.put(x, y, P.glow, y === 39 ? 4 : 3, TAG.GLOW);
    }
  }
  p.put(28, 37, P.metal, 1, TAG.WALL);

  for (let x = wallL - 2; x <= wallR + 2; x++) {
    for (let y = wallBot + 1; y <= wallBot + 2; y++) {
      const brick = ((x + (y === wallBot + 1 ? 0 : 2)) % 5 === 0);
      p.put(x, y, P.stone, brick ? 1 : y === wallBot + 1 ? 4 : 3, TAG.WALL);
    }
  }
  for (let x = dL - 1; x <= dR + 1; x++) {
    p.put(x, wallBot + 2, P.stone, 5, TAG.STONE);
    p.put(x, wallBot + 3, P.stone, 3, TAG.STONE);
  }

  for (let y = roofTop; y <= roofBot; y++) {
    const t = (y - roofTop) / (roofBot - roofTop);
    const xl = Math.round(9 - 9 * t);
    const xr = Math.round(56 + 9 * t);
    const k = Math.floor((y - roofTop - 1) / 4);
    const r = (y - roofTop - 1) % 4;
    for (let x = xl; x <= xr; x++) {
      let tone;
      if (y === roofTop) tone = 6;
      else {
        tone = r === 0 ? 5 : r === 1 ? 4 : r === 2 ? 3 : 1;
        const sx = x + (k % 2) * 3;
        if (r > 0 && r < 3 && sx % 6 === 0) tone = 2;
        if (r > 0 && r < 3 && hash3(Math.floor(sx / 6), k, seed) < 0.3) tone -= 1;
        if (x > xr - 4) tone -= 1;
      }
      const mossy = r >= 1 && r <= 2 && k >= 2 && hash3(x >> 1, k, seed + 9) < 0.07;
      if (mossy) p.put(x, y, P.moss, r === 1 ? 2 : 1, TAG.ROOF);
      else p.put(x, y, P.roof, tone, TAG.ROOF);
    }
  }
  for (let x = 0; x < w; x++) {
    p.put(x, roofBot + 1, P.wood, 1, TAG.WALL);
  }

  const cL = 45;
  const cR = 52;
  for (let y = 0; y <= 13; y++) {
    for (let x = cL; x <= cR; x++) {
      let tone;
      if (y === 0) tone = 5;
      else if (y === 1) tone = x === cL ? 5 : x === cR ? 3 : 0;
      else if (y === 2) tone = 4;
      else {
        const course = Math.floor((y - 3) / 2);
        const mortar = (y - 3) % 2 === 1 || (x + course * 2) % 4 === 0;
        tone = mortar ? 1 : x < cL + 3 ? 4 : x < cR - 1 ? 3 : 2;
      }
      p.put(x, y, P.stone, tone, TAG.STONE);
    }
  }

  p.outline((tag) => (tag & 15) !== TAG.GLOW);
  return p.toSprite({
    name: 'cabin',
    capClass: 'roof',
    ax: w / 2,
    ay: wallBot + 3,
    smoke: { x: 48.5, y: -1 },
    shadow: { dx: 12, dy: 0, rx: 37, ry: 6 },
  });
}
