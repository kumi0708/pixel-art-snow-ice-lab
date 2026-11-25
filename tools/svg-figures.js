/** SVG figures for the README: timing chart, pipeline diagram, palettes (ja + en). */
import { writeFileSync } from 'node:fs';
import { SHADOW_SUMMER, SHADOW_WINTER } from '../src/core/color.js';
import { FLAKE_HEX, ICE_HEX, SNOW_HEX } from '../src/core/palettes.js';
import { FLAKE_PARAMS, SNOW_LAYERS } from '../src/core/snowfall.js';
import { TIMING, stateAt } from '../src/core/timeline.js';

const FONT = "font-family='ui-sans-serif, system-ui, -apple-system, Segoe UI, Hiragino Sans, Noto Sans JP, sans-serif'";
const STAGE = ['#ffffff', '#a9d6ff', '#4f86d9', '#1f2f6b'];
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

const L = {
  ja: {
    tracks: ['キャップ（木・小物）', '地面', '冬の光 k', '凍結', '氷上の雪', '降雪（3層）'],
    seconds: '秒',
    stopNote: '新しい落下を止める時刻（±ジッター）',
    inputs: '入力',
    bake: 'ロード時に1回だけ焼く',
    frame: '毎フレーム（比較と参照だけ）',
    in: ['夏の絵（地面 + 約120スプライト）', 'マスク：水（積もらない）・道・岸', '影と樹冠のカバー', '雪5トーン / 氷5トーン'],
    bk: [
      ['地面ベイク', 'シェルター → シード → 距離場 → blob() → ステージ1〜4 + トーン'],
      ['キャップベイク（スプライトごと）', '雪面の検出 → 候補 → ランク → ステージ1〜3 + トーン'],
      ['氷ベイク（静止した水から）', '岸からの距離・トーン+1・グレア・亀裂・氷上の雪ランク'],
      ['雪片', '295個。各雪片は時刻 t の純粋関数'],
    ],
    fr: [
      ['stateAt(t)', 'capStage・groundStage・k・freeze・iceSnowStage'],
      ['renderFrame()', 'stage ≤ 現在 ? 雪トーン : grade(絵, k)\n氷：dist < 前線 ? 氷 : 生きた水\n青い影の乗算 → 煙 → 雪片'],
      ['320×180 のフレーム', '1フレーム約1ms・フェードなし'],
    ],
    pal: ['雪のトーン（暗 → 明）', '氷のトーン（水より1段明るい）', '雪片（奥・中・手前）', '影の乗算（夏 → 冬）'],
    roles: ['0 亀裂', '1', '2', '3', '4 リム/グレア'],
  },
  en: {
    tracks: ['Caps (trees, props)', 'Ground', 'Winter light k', 'Freeze', 'Snow on ice', 'Snowfall (3 layers)'],
    seconds: 's',
    stopNote: 'no new fall after this (± jitter)',
    inputs: 'Inputs',
    bake: 'Bake once at load',
    frame: 'Every frame (compare + look up)',
    in: ['Summer art (ground + ~120 sprites)', 'Masks: water (never), path, bank', 'Shadow and canopy cover', '5 snow tones / 5 ice tones'],
    bk: [
      ['Ground bake', 'shelter → seeds → distance fields → blob() → stage 1-4 + tone'],
      ['Cap bake (per sprite)', 'surfaces → candidates → rank → stage 1-3 + tone'],
      ['Ice bake (from still water)', 'shore distance, tone + 1, glare, cracks, snow rank'],
      ['Flakes', '295 flakes, each a pure function of time t'],
    ],
    fr: [
      ['stateAt(t)', 'capStage, groundStage, k, freeze, iceSnowStage'],
      ['renderFrame()', 'stage ≤ current ? snow tone : grade(art, k)\nice: dist < front ? ice : live water\nblue shadow multiply → smoke → flakes'],
      ['320×180 frame', '~1 ms per frame, no fades'],
    ],
    pal: ['Snow tones (dark → light)', 'Ice tones (one step lighter than water)', 'Flakes (far, middle, near)', 'Shadow multiply (summer → winter)'],
    roles: ['0 crack', '1', '2', '3', '4 rim/glare'],
  },
};

function timelineSVG(lang, end) {
  const t = L[lang];
  const Wd = 980;
  const padL = 170;
  const padR = 20;
  const top = 18;
  const rowH = 40;
  const rows = 6;
  const Hd = top + rows * rowH + 46;
  const X = (s) => padL + (s / end) * (Wd - padL - padR);
  const Y = (r) => top + r * rowH;
  const p = [];
  p.push(`<svg xmlns='http://www.w3.org/2000/svg' width='${Wd}' height='${Hd}' viewBox='0 0 ${Wd} ${Hd}' ${FONT}>`);
  p.push(`<rect width='${Wd}' height='${Hd}' rx='12' fill='#0c111d'/>`);
  for (let r = 0; r < rows; r++) {
    p.push(`<rect x='0' y='${Y(r)}' width='${Wd}' height='${rowH}' fill='${r % 2 ? '#111829' : '#141c30'}'/>`);
    p.push(`<text x='14' y='${Y(r) + rowH / 2 + 5}' font-size='13' fill='#c9d3ea'>${esc(t.tracks[r])}</text>`);
  }
  for (let s = 0; s <= end; s++) {
    p.push(`<line x1='${X(s)}' y1='${top}' x2='${X(s)}' y2='${Y(rows)}' stroke='#ffffff' stroke-opacity='${s % 2 ? 0.04 : 0.1}'/>`);
    if (s % 2 === 0) p.push(`<text x='${X(s)}' y='${Y(rows) + 18}' font-size='11' fill='#8b97b3' text-anchor='middle'>${s}${t.seconds}</text>`);
  }
  const steps = (r, times) => {
    times.forEach((tt, k) => {
      const x1 = k + 1 < times.length ? X(times[k + 1]) : X(end);
      p.push(`<rect x='${X(tt)}' y='${Y(r) + 7}' width='${x1 - X(tt)}' height='${rowH - 14}' fill='${STAGE[k]}' opacity='0.9'/>`);
      p.push(`<text x='${X(tt) + 5}' y='${Y(r) + rowH / 2 + 4}' font-size='11' font-weight='700' fill='${k === 0 ? '#1b2235' : '#ffffff'}'>${k + 1}</text>`);
      p.push(`<text x='${X(tt)}' y='${Y(r) + 5}' font-size='9.5' fill='#9fb0d0' text-anchor='middle'>${tt}</text>`);
    });
  };
  steps(0, TIMING.capTimes);
  steps(1, TIMING.groundTimes);
  steps(4, TIMING.iceSnowTimes);
  const curve = (r, key, color) => {
    const pts = [];
    for (let k = 0; k <= 240; k++) {
      const tt = (k / 240) * end;
      pts.push(`${X(tt).toFixed(1)},${(Y(r) + rowH - 6 - stateAt(tt)[key] * (rowH - 12)).toFixed(1)}`);
    }
    p.push(`<polyline points='${pts.join(' ')}' fill='none' stroke='${color}' stroke-width='2.5'/>`);
  };
  curve(2, 'winter', '#9fb8ff');
  TIMING.lightKeys.forEach(([tt, v]) => p.push(`<circle cx='${X(tt)}' cy='${Y(2) + rowH - 6 - v * (rowH - 12)}' r='3' fill='#9fb8ff'/>`));
  curve(3, 'freeze', '#8fe3f0');
  SNOW_LAYERS.forEach((Ly, k) => {
    const y = Y(5) + 6 + k * 9.5;
    const a = X(Ly.stop + FLAKE_PARAMS.stopJitter[0]);
    const b = X(Ly.stop + FLAKE_PARAMS.stopJitter[1]);
    p.push(`<rect x='${X(0)}' y='${y}' width='${a - X(0)}' height='8' fill='${FLAKE_HEX[k]}' opacity='0.9'/>`);
    p.push(`<rect x='${a}' y='${y}' width='${b - a}' height='8' fill='${FLAKE_HEX[k]}' opacity='0.35'/>`);
    p.push(`<line x1='${X(Ly.stop)}' y1='${y - 1}' x2='${X(Ly.stop)}' y2='${y + 9}' stroke='#ff5a6e' stroke-width='2'/>`);
  });
  p.push(`<text x='${X(16.6)}' y='${Y(5) + rowH / 2 + 4}' font-size='11' fill='#8b97b3'>← ${esc(t.stopNote)}</text>`);
  p.push('</svg>');
  return p.join('\n');
}

function box(p, x, y, w, h, title, body, color) {
  p.push(`<rect x='${x}' y='${y}' width='${w}' height='${h}' rx='9' fill='#141c30' stroke='${color}' stroke-opacity='0.75'/>`);
  p.push(`<text x='${x + 12}' y='${y + 22}' font-size='13.5' font-weight='700' fill='#e6ecf8'>${esc(title)}</text>`);
  String(body)
    .split('\n')
    .forEach((line, k) => p.push(`<text x='${x + 12}' y='${y + 42 + k * 17}' font-size='11.5' fill='#9fb0d0'>${esc(line)}</text>`));
}

function arrow(p, x1, y1, x2, y2) {
  p.push(`<line x1='${x1}' y1='${y1}' x2='${x2 - 7}' y2='${y2}' stroke='#5d7bb0' stroke-width='2'/>`);
  p.push(`<path d='M${x2} ${y2} l-9 -5 v10 z' fill='#5d7bb0'/>`);
}

function varrow(p, x, y1, y2) {
  p.push(`<line x1='${x}' y1='${y1}' x2='${x}' y2='${y2 - 7}' stroke='#5d7bb0' stroke-width='2'/>`);
  p.push(`<path d='M${x} ${y2} l-5 -9 h10 z' fill='#5d7bb0'/>`);
}

function pipelineSVG(lang) {
  const t = L[lang];
  const Wd = 1040;
  const Hd = 430;
  const p = [`<svg xmlns='http://www.w3.org/2000/svg' width='${Wd}' height='${Hd}' viewBox='0 0 ${Wd} ${Hd}' ${FONT}>`];
  p.push(`<rect width='${Wd}' height='${Hd}' rx='14' fill='#0c111d'/>`);
  const heads = [
    [20, t.inputs, '#8b97b3'],
    [292, t.bake, '#9fd0ff'],
    [700, t.frame, '#ffb454'],
  ];
  heads.forEach(([x, s, c]) => p.push(`<text x='${x}' y='32' font-size='15' font-weight='700' fill='${c}'>${esc(s)}</text>`));
  t.in.forEach((s, k) => {
    p.push(`<rect x='20' y='${52 + k * 86}' width='232' height='66' rx='9' fill='#141c30' stroke='#3a4766'/>`);
    p.push(`<text x='34' y='${90 + k * 86}' font-size='12' fill='#c9d3ea'>${esc(s)}</text>`);
  });
  t.bk.forEach(([title, body], k) => {
    box(p, 292, 52 + k * 86, 372, 66, title, body, '#9fd0ff');
    arrow(p, 252, 85 + k * 86, 292, 85 + k * 86);
  });
  const fy = [52, 140, 324];
  const fh = [66, 166, 66];
  t.fr.forEach(([title, body], k) => box(p, 700, fy[k], 320, fh[k], title, body, '#ffb454'));
  for (let k = 0; k < 4; k++) arrow(p, 664, 85 + k * 86, 700, Math.min(250, 160 + k * 25));
  varrow(p, 860, 118, 140);
  varrow(p, 860, 306, 324);
  p.push('</svg>');
  return p.join('\n');
}

function palettesSVG(lang) {
  const t = L[lang];
  const Wd = 880;
  const rows = [
    [t.pal[0], SNOW_HEX, SNOW_HEX.map((_, k) => String(k))],
    [t.pal[1], ICE_HEX, t.roles],
    [t.pal[2], FLAKE_HEX, ['24 px/s', '34 px/s', '48 px/s']],
  ];
  const Hd = 40 + rows.length * 92 + 100;
  const p = [`<svg xmlns='http://www.w3.org/2000/svg' width='${Wd}' height='${Hd}' viewBox='0 0 ${Wd} ${Hd}' ${FONT}>`];
  p.push(`<rect width='${Wd}' height='${Hd}' rx='12' fill='#0c111d'/>`);
  rows.forEach(([title, colors, notes], r) => {
    const y = 20 + r * 92;
    p.push(`<text x='20' y='${y + 16}' font-size='13' font-weight='700' fill='#e6ecf8'>${esc(title)}</text>`);
    colors.forEach((c, k) => {
      const x = 20 + k * 150;
      p.push(`<rect x='${x}' y='${y + 26}' width='140' height='34' rx='6' fill='${c}' stroke='#ffffff' stroke-opacity='0.15'/>`);
      p.push(`<text x='${x}' y='${y + 76}' font-size='11.5' fill='#9fb0d0'>${c}  ·  ${esc(notes[k])}</text>`);
    });
  });
  const y = 20 + rows.length * 92;
  p.push(`<text x='20' y='${y + 16}' font-size='13' font-weight='700' fill='#e6ecf8'>${esc(t.pal[3])}</text>`);
  [SHADOW_SUMMER, SHADOW_WINTER].forEach((m, k) => {
    const base = [226, 233, 247];
    const c = base.map((v, i) => Math.round(v * m[i]));
    const x = 20 + k * 300;
    p.push(`<rect x='${x}' y='${y + 26}' width='140' height='34' rx='6' fill='rgb(${base.join(',')})'/>`);
    p.push(`<rect x='${x + 70}' y='${y + 26}' width='70' height='34' rx='6' fill='rgb(${c.join(',')})'/>`);
    p.push(`<text x='${x + 150}' y='${y + 48}' font-size='11.5' fill='#9fb0d0'>× (${m.join(', ')})</text>`);
  });
  p.push('</svg>');
  return p.join('\n');
}

export function writeSvgFigures(dir, world) {
  const out = [];
  const end = Math.ceil(world.loopEnd);
  for (const lang of ['ja', 'en']) {
    for (const [name, svg] of [
      [`timeline.${lang}.svg`, timelineSVG(lang, end)],
      [`pipeline.${lang}.svg`, pipelineSVG(lang)],
      [`palettes.${lang}.svg`, palettesSVG(lang)],
    ]) {
      writeFileSync(dir + name, svg);
      out.push([name, Buffer.byteLength(svg)]);
    }
  }
  return out;
}
