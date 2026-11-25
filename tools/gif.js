/**
 * Small animated-GIF encoder (Node only, no dependencies).
 * - per-frame local palette (exact when a frame has <= 255 colours,
 *   popularity + nearest colour otherwise)
 * - frame differencing: only the changed bounding box is stored, and
 *   unchanged pixels inside it become transparent (great for LZW)
 * - LZW coder follows the omggif reference implementation
 */

function lzw(indices, minCodeSize) {
  const out = [];
  let cur = 0;
  let shift = 0;
  const clear = 1 << minCodeSize;
  const eoi = clear + 1;
  let codeSize = minCodeSize + 1;
  let next = eoi + 1;
  let table = new Map();
  const emit = (c) => {
    cur |= c << shift;
    shift += codeSize;
    while (shift >= 8) {
      out.push(cur & 0xff);
      cur >>>= 8;
      shift -= 8;
    }
  };
  emit(clear);
  let ib = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (ib << 8) | k;
    const c = table.get(key);
    if (c === undefined) {
      emit(ib);
      if (next === 4096) {
        emit(clear);
        next = eoi + 1;
        codeSize = minCodeSize + 1;
        table = new Map();
      } else {
        if (next >= 1 << codeSize) codeSize++;
        table.set(key, next++);
      }
      ib = k;
    } else ib = c;
  }
  emit(ib);
  emit(eoi);
  if (shift > 0) out.push(cur & 0xff);
  return out;
}

function buildPalette(rgba, w, box, prevShown) {
  const counts = new Map();
  for (let y = box.y0; y <= box.y1; y++) {
    for (let x = box.x0; x <= box.x1; x++) {
      const o = (y * w + x) * 4;
      if (prevShown && same(rgba, prevShown, o)) continue;
      const key = (rgba[o] << 16) | (rgba[o + 1] << 8) | rgba[o + 2];
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  let colors = [...counts.keys()];
  if (colors.length > 255) colors = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 255).map((e) => e[0]);
  const index = new Map(colors.map((c, i) => [c, i]));
  const lookup = (key) => {
    let i = index.get(key);
    if (i !== undefined) return i;
    const r = key >> 16;
    const g = (key >> 8) & 255;
    const b = key & 255;
    let best = 1e9;
    colors.forEach((c, j) => {
      const d = ((c >> 16) - r) ** 2 + (((c >> 8) & 255) - g) ** 2 + ((c & 255) - b) ** 2;
      if (d < best) {
        best = d;
        i = j;
      }
    });
    index.set(key, i);
    return i;
  };
  return { colors, lookup };
}

const same = (a, b, o) => a[o] === b[o] && a[o + 1] === b[o + 1] && a[o + 2] === b[o + 2];

const u16 = (v) => [v & 255, (v >> 8) & 255];

/** frames: [{ rgba, delay }] with delay in centiseconds. Returns a Buffer. */
export function encodeGIF(frames, w, h) {
  const bytes = [];
  const push = (...a) => {
    for (const v of a) bytes.push(v);
  };
  push(...Buffer.from('GIF89a'), ...u16(w), ...u16(h), 0x00, 0, 0);
  push(0x21, 0xff, 0x0b, ...Buffer.from('NETSCAPE2.0'), 0x03, 0x01, 0, 0, 0x00);

  let shown = null;
  const pending = [];
  for (const f of frames) {
    let box = { x0: 0, y0: 0, x1: w - 1, y1: h - 1 };
    if (shown) {
      let x0 = w;
      let y0 = h;
      let x1 = -1;
      let y1 = -1;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (same(f.rgba, shown, (y * w + x) * 4)) continue;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
      if (x1 < 0) {
        if (pending.length) pending[pending.length - 1].delay += f.delay;
        continue;
      }
      box = { x0, y0, x1, y1 };
    }
    const { colors, lookup } = buildPalette(f.rgba, w, box, shown);
    const trans = shown ? colors.length : -1;
    const n = colors.length + (shown ? 1 : 0);
    let bits = 1;
    while (1 << bits < Math.max(2, n)) bits++;
    const bw = box.x1 - box.x0 + 1;
    const bh = box.y1 - box.y0 + 1;
    const idx = new Uint8Array(bw * bh);
    const next = shown ? shown.slice() : new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const o = ((y + box.y0) * w + x + box.x0) * 4;
        if (shown && same(f.rgba, shown, o)) {
          idx[y * bw + x] = trans;
          continue;
        }
        const key = (f.rgba[o] << 16) | (f.rgba[o + 1] << 8) | f.rgba[o + 2];
        const i = lookup(key);
        idx[y * bw + x] = i;
        const c = colors[i];
        next[o] = c >> 16;
        next[o + 1] = (c >> 8) & 255;
        next[o + 2] = c & 255;
        next[o + 3] = 255;
      }
    }
    shown = next;
    pending.push({ box, bw, bh, idx, colors, bits, trans, delay: f.delay });
  }

  for (const p of pending) {
    push(0x21, 0xf9, 0x04, (1 << 2) | (p.trans >= 0 ? 1 : 0), ...u16(p.delay), Math.max(0, p.trans), 0x00);
    push(0x2c, ...u16(p.box.x0), ...u16(p.box.y0), ...u16(p.bw), ...u16(p.bh), 0x80 | (p.bits - 1));
    for (let i = 0; i < 1 << p.bits; i++) {
      const c = p.colors[i] ?? 0;
      push(c >> 16, (c >> 8) & 255, c & 255);
    }
    const min = Math.max(2, p.bits);
    push(min);
    const data = lzw(p.idx, min);
    for (let k = 0; k < data.length; k += 255) {
      const chunk = data.slice(k, k + 255);
      push(chunk.length, ...chunk);
    }
    push(0x00);
  }
  push(0x3b);
  return Buffer.from(bytes);
}
