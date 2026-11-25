/** Draws the clip's timing tracks with a playhead. Click / drag to scrub. */
import { FLAKE_HEX } from '../core/palettes.js';
import { SNOW_LAYERS, FLAKE_PARAMS } from '../core/snowfall.js';
import { TIMING, stateAt } from '../core/timeline.js';

const STAGE = ['#ffffff', '#a9d6ff', '#4f86d9', '#1f2f6b'];
export const TL = { padL: 92, padR: 14, padT: 8, axis: 18, rows: 6 };

export function timeToX(t, end, width) {
  return TL.padL + (t / end) * (width - TL.padL - TL.padR);
}

export function xToTime(x, end, width) {
  return Math.min(end, Math.max(0, ((x - TL.padL) / (width - TL.padL - TL.padR)) * end));
}

export function drawTimeline(canvas, { t, end, labels, manual }) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const rowH = (h - TL.padT - TL.axis) / TL.rows;
  const X = (v) => timeToX(v, end, w);
  const rowY = (r) => TL.padT + r * rowH;

  ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textBaseline = 'middle';
  for (let s = 0; s <= end; s++) {
    ctx.fillStyle = s % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.09)';
    ctx.fillRect(X(s), TL.padT, 1, h - TL.padT - TL.axis);
    if (s % 2 === 0) {
      ctx.fillStyle = '#8b97b3';
      ctx.fillText(`${s}s`, X(s) - 6, h - TL.axis / 2);
    }
  }
  const names = [labels.caps, labels.ground, labels.light, labels.freeze, labels.iceSnow, labels.snowfall];
  names.forEach((n, r) => {
    ctx.fillStyle = r % 2 ? 'rgba(255,255,255,0.02)' : 'rgba(255,255,255,0.045)';
    ctx.fillRect(0, rowY(r), w, rowH);
    ctx.fillStyle = '#c9d3ea';
    ctx.fillText(n, 8, rowY(r) + rowH / 2);
  });

  const steps = (r, times) => {
    times.forEach((tt, k) => {
      const x0 = X(tt);
      const x1 = k + 1 < times.length ? X(times[k + 1]) : X(end);
      ctx.fillStyle = STAGE[k];
      ctx.globalAlpha = 0.85;
      ctx.fillRect(x0, rowY(r) + 4, x1 - x0, rowH - 8);
      ctx.globalAlpha = 1;
      ctx.fillStyle = k === 0 ? '#1b2235' : '#ffffff';
      ctx.fillText(String(k + 1), x0 + 4, rowY(r) + rowH / 2);
    });
  };
  steps(0, TIMING.capTimes);
  steps(1, TIMING.groundTimes);
  steps(4, TIMING.iceSnowTimes);

  const curve = (r, f, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let k = 0; k <= 200; k++) {
      const tt = (k / 200) * end;
      const y = rowY(r) + rowH - 3 - f(tt) * (rowH - 6);
      if (k) ctx.lineTo(X(tt), y);
      else ctx.moveTo(X(tt), y);
    }
    ctx.stroke();
  };
  curve(2, (tt) => stateAt(tt).winter, '#9fb8ff');
  curve(3, (tt) => stateAt(tt).freeze, '#8fe3f0');

  SNOW_LAYERS.forEach((L, k) => {
    const y = rowY(5) + 3 + k * ((rowH - 6) / 3);
    const hh = (rowH - 6) / 3 - 1;
    ctx.fillStyle = FLAKE_HEX[k];
    ctx.globalAlpha = 0.85;
    ctx.fillRect(X(0), y, X(L.stop + FLAKE_PARAMS.stopJitter[0]) - X(0), hh);
    ctx.globalAlpha = 0.35;
    ctx.fillRect(X(L.stop + FLAKE_PARAMS.stopJitter[0]), y, X(L.stop + FLAKE_PARAMS.stopJitter[1]) - X(L.stop + FLAKE_PARAMS.stopJitter[0]), hh);
    ctx.globalAlpha = 1;
  });

  const px = X(t);
  ctx.fillStyle = manual ? '#ffb454' : '#ff5a6e';
  ctx.fillRect(px - 1, TL.padT - 4, 2, h - TL.padT - TL.axis + 6);
  ctx.beginPath();
  ctx.moveTo(px - 6, TL.padT - 6);
  ctx.lineTo(px + 6, TL.padT - 6);
  ctx.lineTo(px, TL.padT + 2);
  ctx.fill();
}
