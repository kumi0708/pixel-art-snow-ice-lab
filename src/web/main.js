import { runChecklist } from '../core/checks.js';
import { renderFrame } from '../core/renderer.js';
import { buildScene } from '../core/scene.js';
import { SUMMER, stateAt } from '../core/timeline.js';
import { VIEWS, renderView } from '../core/views.js';
import { buildWorld } from '../core/world.js';
import { GALLERY_IMAGES, I18N } from './i18n.js';
import { drawTimeline, xToTime } from './timelineView.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
let savedLang = null;
try {
  savedLang = localStorage.getItem('snow-lab-lang');
} catch {
  /* private mode */
}
const ui = {
  lang: params.get('lang') === 'en' || (!params.get('lang') && savedLang === 'en') ? 'en' : 'ja',
  t: 0,
  playing: true,
  speed: 1,
  loop: true,
  flakes: true,
  view: 'final',
  compare: false,
  split: 0.5,
  manual: null,
  frameMs: 0,
};
const T = () => I18N[ui.lang];

const LEGENDS = {
  stages: [['#ffffff', '1'], ['#a9d6ff', '2'], ['#4f86d9', '3'], ['#1f2f6b', '4'], ['#07090d', { ja: '積もらない', en: 'never' }], ['#5a3d28', { ja: '踏み跡', en: 'trodden' }]],
  parts: [['#ffffff', { ja: '芯', en: 'core' }], ['#7fe0ff', { ja: '外周', en: 'ring' }], ['#ffd84a', { ja: '単独の粒', en: 'speck' }], ['#4f86d9', { ja: '一斉充填', en: 'fill' }], ['#ff5a6e', { ja: '穴', en: 'hole' }]],
  shelter: [['#f2e6c8', '0'], ['#8f8597', '0.5'], ['#25194a', '1']],
  seeds: [['#ffffff', 'S1 ×55'], ['#5fe3ff', 'S2 ×90'], ['#ffa53d', 'S2w ×25'], ['#ff5bd2', 'S3w ×70']],
  tones: [['#546088', '0'], ['#8090ba', '1'], ['#b8c6e4', '2'], ['#e2e9f7', '3'], ['#f8faff', '4']],
  caps: [['#ff465a', { ja: '雪面の始まり', en: 'surface start' }], ['#ffffff', '1'], ['#a9d6ff', '2'], ['#4f86d9', '3']],
  ice: [['#ffffff', { ja: '凍結前線', en: 'front' }], ['#ffe278', { ja: 'グレア', en: 'glare' }], ['#ff465a', { ja: '亀裂', en: 'crack' }]],
};

const sceneT0 = performance.now();
const scene = buildScene(7);
const sceneMs = performance.now() - sceneT0;
const bake = (snowSeed) => {
  const w = buildWorld({ scene, snowSeed });
  w.ms.scene = sceneMs;
  return w;
};
let world = bake(1);

const screen = $('screen');
const ctx = screen.getContext('2d');
const img = ctx.createImageData(world.W, world.H);
const summerBuf = new Uint8ClampedArray(world.W * world.H * 4);

function label(v) {
  return typeof v === 'string' ? v : v[ui.lang];
}

function buildViews() {
  const box = $('views');
  box.innerHTML = '';
  for (const v of VIEWS) {
    const b = document.createElement('button');
    b.className = 'chip' + (ui.view === v && !ui.compare ? ' on' : '');
    b.textContent = T().views[v];
    b.onclick = () => {
      ui.view = v;
      ui.compare = false;
      refreshPanel();
    };
    box.appendChild(b);
  }
  const c = document.createElement('button');
  c.className = 'chip compare' + (ui.compare ? ' on' : '');
  c.textContent = T().compare;
  c.onclick = () => {
    ui.compare = !ui.compare;
    ui.view = 'final';
    refreshPanel();
  };
  box.appendChild(c);
  $('view-help').textContent = ui.compare ? '' : T().help[ui.view];
  const legend = $('legend');
  legend.innerHTML = '';
  for (const [color, text] of LEGENDS[ui.view] && !ui.compare ? LEGENDS[ui.view] : []) {
    const s = document.createElement('span');
    s.innerHTML = `<i style="background:${color}"></i>${label(text)}`;
    legend.appendChild(s);
  }
}

function buildChecks() {
  $('bake-ms').textContent = T().bakeMs(world.ms);
  $('bake-seed').textContent = `${T().bakeSeed}: ${world.snowSeed}`;
  $('stats').innerHTML = T()
    .stats(world.stats)
    .map((s) => `<li>${s}</li>`)
    .join('');
  const list = $('checks');
  list.innerHTML = '';
  for (const c of runChecklist(world)) {
    const li = document.createElement('li');
    li.className = c.ok ? 'ok' : 'bad';
    li.innerHTML = `<b>${c.ok ? '✔' : '✘'}</b> ${T().checks[c.id]} <small>${c.value}</small>`;
    list.appendChild(li);
  }
}

function buildGallery() {
  const g = $('gallery');
  g.innerHTML = '';
  T().gallery.forEach(([title, text], k) => {
    const f = document.createElement('figure');
    const src = GALLERY_IMAGES[k].replace('{lang}', ui.lang);
    f.innerHTML = `<img loading="lazy" src="${src}" alt="${title}"><figcaption><b>${title}</b>${text}</figcaption>`;
    g.appendChild(f);
  });
}

function applyText() {
  document.documentElement.lang = ui.lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const v = T()[el.dataset.i18n];
    if (typeof v === 'string') el.textContent = v;
  });
  for (const [key, text] of Object.entries(T().m)) $(`lbl-${key}`).textContent = text;
  $('lang').textContent = T().langButton;
  setPlaying(ui.playing);
  refreshPanel();
  buildChecks();
  buildGallery();
}

function refreshPanel() {
  buildViews();
  $('manual-badge').hidden = !ui.manual;
}

function setPlaying(p) {
  ui.playing = p;
  $('play').textContent = p ? `❚❚ ${T().pause}` : `▶ ${T().play}`;
}

const SLIDERS = [
  ['ground', 'groundStage'],
  ['caps', 'capStage'],
  ['winter', 'winter'],
  ['freeze', 'freeze'],
  ['iceSnow', 'iceSnowStage'],
];
for (const [id, key] of SLIDERS) {
  $(`m-${id}`).addEventListener('input', (e) => {
    if (!ui.manual) ui.manual = { ...stateAt(ui.t) };
    ui.manual[key] = Number(e.target.value);
    refreshPanel();
  });
}
$('follow').onclick = () => {
  ui.manual = null;
  refreshPanel();
};
$('play').onclick = () => setPlaying(!ui.playing);
$('loop').onchange = (e) => (ui.loop = e.target.checked);
$('flakes').onchange = (e) => (ui.flakes = e.target.checked);
document.querySelectorAll('[data-speed]').forEach((b) => {
  b.onclick = () => {
    ui.speed = Number(b.dataset.speed);
    document.querySelectorAll('[data-speed]').forEach((o) => o.classList.toggle('on', o === b));
  };
});
$('lang').onclick = () => {
  ui.lang = ui.lang === 'ja' ? 'en' : 'ja';
  try {
    localStorage.setItem('snow-lab-lang', ui.lang);
  } catch {
    /* ignore */
  }
  applyText();
};
$('rebake').onclick = () => {
  $('rebake').disabled = true;
  setTimeout(() => {
    world = bake(1 + Math.floor(Math.random() * 9999));
    buildChecks();
    $('rebake').disabled = false;
  }, 20);
};

const tl = $('timeline');
let scrubbing = false;
let wasPlaying = false;
const scrub = (e) => {
  const r = tl.getBoundingClientRect();
  ui.t = xToTime(e.clientX - r.left, world.loopEnd, r.width);
  ui.manual = null;
  refreshPanel();
};
tl.addEventListener('pointerdown', (e) => {
  scrubbing = true;
  wasPlaying = ui.playing;
  setPlaying(false);
  tl.setPointerCapture(e.pointerId);
  scrub(e);
});
tl.addEventListener('pointermove', (e) => scrubbing && scrub(e));
tl.addEventListener('pointerup', () => {
  scrubbing = false;
  setPlaying(wasPlaying);
});

let splitting = false;
const split = (e) => {
  const r = screen.getBoundingClientRect();
  ui.split = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
};
screen.addEventListener('pointerdown', (e) => {
  if (!ui.compare) return;
  splitting = true;
  screen.setPointerCapture(e.pointerId);
  split(e);
});
screen.addEventListener('pointermove', (e) => splitting && split(e));
screen.addEventListener('pointerup', () => (splitting = false));

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'Space') {
    e.preventDefault();
    setPlaying(!ui.playing);
  } else if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') {
    ui.t = Math.min(world.loopEnd, Math.max(0, ui.t + (e.code === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 1 : 0.1)));
  } else if (/^Digit[1-8]$/.test(e.code)) {
    ui.view = VIEWS[Number(e.code.slice(5)) - 1];
    ui.compare = false;
    refreshPanel();
  }
});

function fitScreen() {
  const avail = $('screen-wrap').clientWidth;
  const scale = avail >= 640 ? Math.floor(avail / 320) : avail / 320;
  screen.style.width = `${320 * scale}px`;
  screen.style.height = `${180 * scale}px`;
}
window.addEventListener('resize', fitScreen);

function syncSliders(st) {
  for (const [id, key] of SLIDERS) {
    const el = $(`m-${id}`);
    if (document.activeElement !== el) el.value = st[key];
    $(`v-${id}`).textContent = Number.isInteger(st[key]) ? st[key] : st[key].toFixed(2);
  }
}

let last = performance.now();
let msShown = 0;
function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (ui.playing) {
    ui.t += dt * ui.speed;
    if (ui.t > world.loopEnd) {
      if (ui.loop) ui.t = 0;
      else {
        ui.t = world.loopEnd;
        setPlaying(false);
      }
    }
  }
  const st = ui.manual ? { ...ui.manual, t: ui.t } : stateAt(ui.t);
  const t0 = performance.now();
  if (ui.compare) {
    renderFrame(world, { ...SUMMER, t: ui.t }, summerBuf, { flakes: false });
    renderFrame(world, st, img.data, { flakes: ui.flakes });
    const sx = Math.round(ui.split * world.W);
    for (let y = 0; y < world.H; y++) {
      for (let x = 0; x < sx; x++) {
        const o = (y * world.W + x) * 4;
        img.data[o] = summerBuf[o];
        img.data[o + 1] = summerBuf[o + 1];
        img.data[o + 2] = summerBuf[o + 2];
      }
      if (sx > 0 && sx < world.W) {
        const o = (y * world.W + sx) * 4;
        img.data[o] = img.data[o + 1] = img.data[o + 2] = 255;
      }
    }
  } else if (ui.view === 'final') renderFrame(world, st, img.data, { flakes: ui.flakes });
  else renderView(world, st, ui.view, img.data);
  ui.frameMs = ui.frameMs * 0.92 + (performance.now() - t0) * 0.08;
  ctx.putImageData(img, 0, 0);
  drawTimeline(tl, { t: ui.t, end: world.loopEnd, labels: T().tracks, manual: !!ui.manual });
  $('clock').textContent = `${ui.t.toFixed(1)} / ${world.loopEnd.toFixed(1)} s`;
  syncSliders(st);
  if (now - msShown > 500) {
    msShown = now;
    $('frame-ms').textContent = T().frameMs(ui.frameMs);
  }
  requestAnimationFrame(tick);
}

applyText();
fitScreen();
requestAnimationFrame(tick);
