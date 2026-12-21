// Игра целиком: меню, бой, сохранение.
import { World } from './sim.js';
import { ENEMIES, THEMES, fightersFor } from './data.js';
import { generate, GEN_DEFAULTS } from './generator.js';
import { Renderer } from './render.js';
import { Input, LABELS } from './input.js';
import { TouchControls, hasTouch } from './touch.js';
import { Sound } from './audio.js';
import { SETTINGS_SPEC, loadSettings, saveSettings, loadProgress, saveProgress, simSettings, defaultSettings } from './settings.js';
import { VERSION } from './version.js';

const STEP = 1 / 120;
const $ = (id) => document.getElementById(id);
const ui = $('ui');
const canvas = $('game');

let settings = loadSettings();
let progress = loadProgress();
const input = new Input(window);
const sound = new Sound();
const renderer = new Renderer(canvas);
input.onConnect = (gp, on) => {
  toast((on ? '🎮 Геймпад подключён: ' : 'Геймпад отключён: ') + gp.id.replace(/\(.*?\)/g, '').trim().slice(0, 50));
  if (screen && screen.name === 'title') show(titleScreen);
};
sound.setVolumes(settings.sfx / 100, settings.music / 100);

let mode = 'menu'; // menu | fight | paused | result
let world = null;
let fight = null; // { kind: 'path' | 'gen', index, gen }
let acc = 0;
let screen = null;
let resultShown = false;

// ---------------------------------------------------------------- фон меню
function attractWorld() {
  const w = new World({ enemies: [], settings: simSettings(settings) });
  w.player.x = w.cx + 330;
  w.player.y = w.cy + 40;
  w.player.ang = Math.PI * 0.85;
  renderer.setWorld(w, THEMES.ruins, settings, {});
  renderer.hudOff = true;
  world = w;
}

// ---------------------------------------------------------------- меню
function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function show(build) {
  const s = build();
  ui.innerHTML = '';
  ui.appendChild(s.el);
  s.items = [...s.el.querySelectorAll('.item')];
  s.focus = Math.min(s.focus || 0, s.items.length - 1);
  s.items.forEach((it, i) => {
    it.addEventListener('mouseenter', () => setFocus(s, i));
    it.addEventListener('click', (e) => {
      if (e.target.tagName === 'INPUT') return;
      setFocus(s, i);
      activate(s, it);
    });
    const r = it.querySelector('input[type=range]');
    if (r) r.addEventListener('input', () => s.onRange && s.onRange(it, Number(r.value)));
  });
  screen = s;
  setFocus(s, s.focus);
}

function hide() {
  ui.innerHTML = '';
  screen = null;
}

function setFocus(s, i) {
  if (!s.items.length) return;
  s.focus = (i + s.items.length) % s.items.length;
  s.items.forEach((it, j) => it.classList.toggle('focus', j === s.focus));
  const it = s.items[s.focus];
  it.scrollIntoView({ block: 'nearest' });
  if (s.onFocus) s.onFocus(it);
}

function activate(s, it) {
  sound.ensure();
  if (it.classList.contains('disabled')) {
    sound.play('noFlask');
    return;
  }
  sound.play('uiOk');
  if (s.onActivate) s.onActivate(it);
}

function el(html, cls = '') {
  const d = document.createElement('div');
  d.className = 'screen ' + cls;
  d.innerHTML = html;
  return d;
}

function footer() {
  const L = LABELS[input.lastDevice];
  if (input.lastDevice === 'touch') return `<div class="footer"><span>v${VERSION}</span></div>`;
  return `<div class="footer"><span><b>${L.confirm}</b> выбрать</span><span><b>${L.back}</b> назад</span><span>v${VERSION}</span></div>`;
}

let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  if (screen && screen.name === 'title') show(titleScreen);
});

function titleScreen() {
  const beaten = ENEMIES.filter((e) => progress.beaten[e.id]).length;
  const items = [
    ['path', `Путь <span class="grow"></span><span class="meta">${beaten} / ${ENEMIES.length}</span>`],
    ['gen', 'Испытание <span class="grow"></span><span class="meta">генератор</span>'],
    ['settings', 'Настройки'],
    ['controls', 'Управление и приёмы'],
    ['padtest', 'Проверка геймпада'],
  ];
  if (installPrompt) items.push(['install', 'Установить игру']);
  if (document.fullscreenEnabled) items.push(['fullscreen', document.fullscreenElement ? 'Обычный экран' : 'Во весь экран']);
  items.push(['home', '← Все игры']);
  const html = `<h1>ПЕПЕЛЬНЫЙ КЛИНОК</h1><div class="sub">Двадцать пять поединков в остывающем мире</div>
    <div class="list" style="min-width:340px">${items.map(([a, t]) => `<button class="item" data-act="${a}">${t}</button>`).join('')}</div>
    <div class="help" style="text-align:center">${input.padCount ? '' : hasTouch() ? 'На телефоне в бою появятся кнопки на экране. Геймпад тоже можно подключить.' : 'Геймпад пока не виден: нажмите на нём любую кнопку, пока открыта игра.'}</div>${footer()}`;
  return {
    name: 'title', el: el(html, 'title-screen'),
    onActivate(it) {
      const a = it.dataset.act;
      if (a === 'path') show(pathScreen);
      if (a === 'gen') show(genScreen);
      if (a === 'settings') show(() => settingsScreen(() => show(titleScreen)));
      if (a === 'controls') show(controlsScreen);
      if (a === 'padtest') show(padTestScreen);
      if (a === 'install' && installPrompt) {
        installPrompt.prompt();
        installPrompt.userChoice.finally(() => { installPrompt = null; show(titleScreen); });
      }
      if (a === 'fullscreen') {
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => toast('Браузер не дал развернуть экран'));
        setTimeout(() => show(titleScreen), 300);
      }
      if (a === 'home') location.href = '../';
    },
    back() {},
  };
}

function unlocked(i) {
  return settings.unlockAll || i === 0 || !!progress.beaten[ENEMIES[i - 1].id];
}

function fmtTime(t) {
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

let pathFocus = null;
function pathScreen() {
  const rows = ENEMIES.map((e, i) => {
    const b = progress.beaten[e.id];
    const ok = unlocked(i);
    const name = ok ? esc(e.name) : '· · ·';
    return `<button class="item ${ok ? '' : 'disabled'}" data-i="${i}">
      <span class="num">${i + 1}</span><span>${name}</span>${e.boss ? '<span class="badge">босс</span>' : ''}
      <span class="grow"></span>${b ? `<span class="done">✓ ${fmtTime(b.best)}</span>` : ok ? '' : '🔒'}</button>`;
  }).join('');
  const html = `<h2>Путь</h2><div class="list" style="max-height:62vh">${rows}</div><div class="help" id="help"></div>
    <div class="row"><button class="item" data-act="back">← Назад</button></div>${footer()}`;
  const firstOpen = ENEMIES.findIndex((e, i) => unlocked(i) && !progress.beaten[e.id]);
  return {
    name: 'path', el: el(html, 'wide'), focus: pathFocus ?? Math.max(0, firstOpen),
    onFocus(it) {
      if (it.dataset.act) return;
      const i = Number(it.dataset.i);
      pathFocus = i;
      const e = ENEMIES[i];
      const h = $('help');
      if (h) h.textContent = unlocked(i) ? (e.title || '') + (THEMES[e.theme] ? ' · ' + THEMES[e.theme].name : '') : 'Откроется после победы над предыдущим противником.';
    },
    onActivate(it) {
      if (it.dataset.act === 'back') return show(titleScreen);
      startPath(Number(it.dataset.i));
    },
    back() { show(titleScreen); },
  };
}

const GEN_SPEC = [
  { key: 'difficulty', label: 'Сложность', type: 'range', min: 1, max: 10, step: 1, unit: '' },
  { key: 'count', label: 'Противников сразу', type: 'range', min: 1, max: 3, step: 1, unit: '' },
  { key: 'boss', label: 'Босс (две фазы)', type: 'bool' },
  { key: 'body', label: 'Кто', type: 'choice', options: [['any', 'любой'], ['human', 'воин'], ['beast', 'зверь'], ['spirit', 'дух']] },
  { key: 'perilous', label: 'Опасные атаки', type: 'bool' },
  { key: 'ranged', label: 'Снаряды и зоны', type: 'bool' },
];

let genOpts = Object.assign({}, GEN_DEFAULTS, progress.genOpts || {});

function valText(spec, v) {
  if (spec.type === 'bool') return v ? 'да' : 'нет';
  if (spec.type === 'choice') return (spec.options.find((o) => o[0] === v) || spec.options[0])[1];
  return v + (spec.unit ? ' ' + spec.unit : '');
}

function rowHtml(spec, v) {
  const range = spec.type === 'range' ? `<input type="range" min="${spec.min}" max="${spec.max}" step="${spec.step}" value="${v}" tabindex="-1">` : '';
  return `<div class="item" data-key="${spec.key}"><span class="grow">${spec.label}</span>${range}<span class="val">${valText(spec, v)}</span></div>`;
}

function adjust(spec, obj, dir) {
  const v = obj[spec.key];
  if (spec.type === 'bool') obj[spec.key] = !v;
  else if (spec.type === 'choice') {
    const i = spec.options.findIndex((o) => o[0] === v);
    obj[spec.key] = spec.options[(i + dir + spec.options.length) % spec.options.length][0];
  } else obj[spec.key] = Math.max(spec.min, Math.min(spec.max, Math.round((v + dir * spec.step) * 100) / 100));
}

function refreshRow(it, spec, v) {
  it.querySelector('.val').textContent = valText(spec, v);
  const r = it.querySelector('input[type=range]');
  if (r) r.value = v;
}

function genScreen() {
  const last = progress.gen;
  const html = `<h2>Испытание</h2><div class="list">
    ${GEN_SPEC.map((s) => rowHtml(s, genOpts[s.key])).join('')}
    <button class="item" data-act="go">⚔ В бой — новый противник</button>
    ${last ? `<button class="item" data-act="again">↻ Тот же противник ещё раз <span class="grow"></span><span class="meta">${esc(last.name)}</span></button>` : ''}
    <button class="item" data-act="back">← Назад</button></div>
    <div class="help" id="help">Противник собирается случайно из ударов и приёмов под выбранную сложность.</div>${footer()}`;
  const s = {
    name: 'gen', el: el(html),
    adjust(it, dir) {
      const spec = GEN_SPEC.find((x) => x.key === it.dataset.key);
      if (!spec) return false;
      adjust(spec, genOpts, dir);
      refreshRow(it, spec, genOpts[spec.key]);
      progress.genOpts = genOpts;
      saveProgress(progress);
      sound.play('ui');
      return true;
    },
    onRange(it, v) {
      genOpts[it.dataset.key] = v;
      refreshRow(it, GEN_SPEC.find((x) => x.key === it.dataset.key), v);
      progress.genOpts = genOpts;
      saveProgress(progress);
    },
    onActivate(it) {
      if (it.dataset.key) return s.adjust(it, 1);
      const a = it.dataset.act;
      if (a === 'go') startGen(Object.assign({}, genOpts, { seed: 0 }));
      if (a === 'again' && progress.gen) startGen(progress.gen.opts);
      if (a === 'back') show(titleScreen);
    },
    back() { show(titleScreen); },
  };
  return s;
}

function settingsScreen(onBack) {
  const html = `<h2>Настройки</h2><div class="list" style="max-height:62vh">
    ${SETTINGS_SPEC.map((s) => rowHtml(s, settings[s.key])).join('')}
    <button class="item" data-act="reset">Вернуть настройки по умолчанию</button>
    <button class="item" data-act="wipe">Стереть прогресс пути</button>
    <button class="item" data-act="back">← Назад</button></div>
    <div class="help" id="help"></div>${footer()}`;
  let wipeArmed = false;
  const s = {
    name: 'settings', el: el(html, 'wide'),
    onFocus(it) {
      const spec = SETTINGS_SPEC.find((x) => x.key === it.dataset.key);
      const h = $('help');
      if (h) h.textContent = spec ? spec.help || '' : it.dataset.act === 'wipe' ? 'Нажмите дважды, чтобы стереть победы на пути.' : '';
    },
    adjust(it, dir) {
      const spec = SETTINGS_SPEC.find((x) => x.key === it.dataset.key);
      if (!spec) return false;
      adjust(spec, settings, dir);
      refreshRow(it, spec, settings[spec.key]);
      applySettings();
      sound.play('ui');
      return true;
    },
    onRange(it, v) {
      settings[it.dataset.key] = v;
      refreshRow(it, SETTINGS_SPEC.find((x) => x.key === it.dataset.key), v);
      applySettings();
    },
    onActivate(it) {
      if (it.dataset.key) return s.adjust(it, 1);
      const a = it.dataset.act;
      if (a === 'reset') {
        settings = defaultSettings();
        applySettings();
        show(() => settingsScreen(onBack));
        toast('Настройки сброшены');
      }
      if (a === 'wipe') {
        if (!wipeArmed) {
          wipeArmed = true;
          it.textContent = 'Точно стереть? Нажмите ещё раз';
          return;
        }
        progress.beaten = {};
        progress.deaths = 0;
        saveProgress(progress);
        it.textContent = 'Прогресс стёрт';
      }
      if (a === 'back') onBack();
    },
    back: onBack,
  };
  return s;
}

function applySettings() {
  saveSettings(settings);
  sound.setVolumes(settings.sfx / 100, settings.music / 100);
  renderer.settings = settings;
  if (world && world.settings) Object.assign(world.settings, simSettings(settings));
}

function controlsScreen() {
  const P = LABELS.pad, K = LABELS.kb, T = LABELS.touch;
  const rows = [
    ['Движение по арене', P.move + ' / крестовина', K.move + ' / стрелки', T.move],
    ['Захват цели — вкл/выкл', P.lock, K.lock, T.lock],
    ['Сменить цель (при захвате)', P.lockNext, K.lockNext, T.lockNext],
    ['Куда смотреть без захвата', 'правый стик', '—', '—'],
    ['Лёгкая атака (серия до 3)', P.light, K.light, T.light],
    ['Тяжёлая атака', P.heavy, K.heavy, T.heavy],
    ['Блок — удерживать', P.block, K.block, T.block],
    ['Парирование — нажать вовремя', P.block, K.block, T.block],
    ['Уклонение (кувырок)', P.dodge, K.dodge, T.dodge],
    ['Лечение', P.heal, K.heal, T.heal],
    ['Прыжок', P.jump, K.jump, T.jump],
    ['Пауза', P.pause, K.pause, T.pause],
  ];
  const html = `<h2>Управление и приёмы</h2>
    <div class="prose" style="max-height:66vh">
    <table class="controls"><tr><td></td><td>Геймпад</td><td>Клавиатура</td><td>Экран</td></tr>
    ${rows.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td></tr>`).join('')}</table>
    <p><b>На телефоне</b> — палец на левой половине экрана работает как стик (где коснулись, там и центр), кнопки — справа.
    Кувырок идёт туда, куда ведёт палец слева.</p>
    <p><b>Слева, где стик:</b> двойной тап — захват цели; коснуться и держать палец на месте — фляга (кольцо вокруг стика
    заполняется; сдвиньте палец, чтобы передумать).</p>
    <p><b>Жесты</b> (по умолчанию; в настройках «Действия пальцем» можно выбрать кнопки) — вместо кнопок правая половина экрана: тап — удар, тап и держать — сильный удар,
    провести вниз — уворот, вправо — парирование (не отпускать — держать блок), вверх — прыжок, влево — тоже фляга.</p>
    <p><b>Захват цели</b> — нажмите правый стик: герой всегда смотрит на противника, а левый стик водит его по кругу вокруг него.
    Без захвата герой смотрит туда, куда идёт, а удар сам доворачивает на ближайшего противника перед ним.</p>
    <p><b>Кувырок</b> — в сторону, куда наклонён стик; без наклона — отскок назад. От выпадов и широких ударов проще уйти вбок.</p>
    <p><b>Блок</b> гасит удар спереди, но тратит выносливость. Кончилась — защита пробита. Удар в спину блок не держит.</p>
    <p><b>Парирование</b> — нажмите LB перед самым ударом (окно — в настройках). Выносливость не тратится, противник теряет равновесие.
    Парированный снаряд летит обратно.</p>
    <p><b>Равновесие</b> — жёлтая полоса под здоровьем противника. Заполнится — противник падает на колено, и следующий удар наносит тройной урон.</p>
    <p><b>Точное уклонение</b> — кувырок в последний момент перед ударом: время замедляется, выносливость восстанавливается, следующий удар сильнее.</p>
    <p><b>Красный знак</b> над противником — эту атаку нельзя блокировать и парировать: уклоняйтесь. Красным на земле показано, куда она придётся.
    Низкие подсечки и волны по земле можно перепрыгнуть.</p>
    <p>Фляги лечения восстанавливаются перед каждым боем. Пока пьёте — вы уязвимы, и противники это знают.</p>
    </div><div class="row"><button class="item" data-act="back">← Назад</button></div>${footer()}`;
  return {
    name: 'controls', el: el(html, 'wide'),
    onActivate() { show(titleScreen); },
    back() { show(titleScreen); },
  };
}

const BTN_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', '↑', '↓', '←', '→', 'Xbox'];
function padTestScreen() {
  const html = `<h2>Проверка геймпада</h2>
    <div class="prose" id="padtest" style="max-height:60vh;font-family:monospace;font-size:14px;white-space:pre-wrap"></div>
    <div class="help">Чтобы выйти — держите B полсекунды, или Esc, или кнопка ниже.</div>
    <div class="row"><button class="item" data-act="back">← Назад</button></div>`;
  let holdB = 0;
  return {
    name: 'padtest', el: el(html, 'wide'),
    noNavBack: true,
    tick(dt, inp) {
      const box = $('padtest');
      if (!box) return;
      const pads = input.pads();
      const lines = [];
      if (!pads.length) {
        lines.push('Браузер не видит ни одного геймпада.', '',
          '• Нажмите любую кнопку на геймпаде — браузер показывает его странице только после нажатия.',
          '• Проверьте, что геймпад подключён к этому устройству (провод или Bluetooth) и работает в других играх.',
          '• Если открыто в Steam или в другой программе, которая перехватывает геймпад, — закройте её.',
          '• Особых разрешений не нужно; адрес должен быть https.',
          '', 'navigator.getGamepads: ' + (navigator.getGamepads ? 'есть' : 'НЕТ — браузер не поддерживает геймпады'),
          'Браузер: ' + navigator.userAgent);
      }
      for (const p of pads) {
        const raw = p.buttons.map((b, i) => (b.pressed || b.value > 0.1 ? i + (b.value > 0 && b.value < 1 ? '(' + b.value.toFixed(2) + ')' : '') : null)).filter((x) => x !== null);
        lines.push(`#${p.index} ${p.id}`, `   раскладка: ${p.mapping || 'нестандартная'}, кнопок ${p.buttons.length}, осей ${p.axes.length}${p.index === input.activePad ? ', активный' : ''}`,
          `   нажаты (номера): ${raw.join(' ') || '—'}`,
          `   оси: ${p.axes.map((v) => v.toFixed(2)).join('  ')}`);
        const n = input.normalize(p);
        lines.push(`   как Xbox: ${n.btn.map((v, i) => (v ? BTN_NAMES[i] : null)).filter(Boolean).join(' ') || '—'}`, '');
      }
      const acts = Object.keys(inp.held).filter((k) => inp.held[k]);
      lines.push('Действия игры сейчас: ' + (acts.join(', ') || '—') + (Math.hypot(inp.moveX, inp.moveY) > 0.2 ? `, движение ${inp.moveX.toFixed(2)} ${inp.moveY.toFixed(2)}` : '') + (Math.hypot(inp.aimX, inp.aimY) > 0.2 ? `, правый стик ${inp.aimX.toFixed(2)} ${inp.aimY.toFixed(2)}` : ''));
      box.textContent = lines.join('\n');
      holdB = inp.held.back && input.lastDevice === 'pad' ? holdB + dt : 0;
      if (holdB > 0.5 || (inp.pressed.back && input.lastDevice === 'kb')) show(titleScreen);
    },
    onActivate() { show(titleScreen); },
    back() { show(titleScreen); },
  };
}

function pauseScreen() {
  const html = `<h2>Пауза</h2><div class="list">
    <button class="item" data-act="resume">Продолжить</button>
    <button class="item" data-act="restart">Начать бой заново</button>
    <button class="item" data-act="settings">Настройки</button>
    <button class="item" data-act="controls">Управление</button>
    <button class="item" data-act="quit">Выйти в меню</button></div>${footer()}`;
  return {
    name: 'pause', el: el(html),
    onActivate(it) {
      const a = it.dataset.act;
      if (a === 'resume') resume();
      if (a === 'restart') restart();
      if (a === 'settings') show(() => settingsScreen(() => show(pauseScreen)));
      if (a === 'controls') show(() => Object.assign(controlsScreen(), { back: () => show(pauseScreen), onActivate: () => show(pauseScreen) }));
      if (a === 'quit') toMenu();
    },
    back: resume,
  };
}

function resultScreen(win) {
  const st = world.stats;
  const isPath = fight.kind === 'path';
  const next = isPath && fight.index + 1 < ENEMIES.length && unlocked(fight.index + 1);
  const html = `<h2 class="${win ? 'result-win' : 'result-lose'}">${win ? 'Победа' : 'Поражение'}</h2>
    <div class="stats">
      <span>Противник</span><span>${esc(fight.name)}</span>
      <span>Время боя</span><span>${fmtTime(st.time)}</span>
      <span>Парирований</span><span>${st.parries}</span>
      <span>Точных уклонений</span><span>${st.perfectDodges}</span>
      <span>Блоков</span><span>${st.blocks}</span>
      <span>Пропущено ударов</span><span>${st.hitsTaken}</span>
      <span>Сломлено равновесие</span><span>${st.crits}</span>
    </div>
    <div class="list">
      ${win && next ? '<button class="item" data-act="next">Следующий противник →</button>' : ''}
      ${win && fight.kind === 'gen' ? '<button class="item" data-act="newgen">Новый противник</button>' : ''}
      <button class="item" data-act="restart">${win ? 'Сразиться ещё раз' : 'Ещё раз'}</button>
      <button class="item" data-act="quit">В меню</button>
    </div>${footer()}`;
  return {
    name: 'result', el: el(html),
    onActivate(it) {
      const a = it.dataset.act;
      if (a === 'next') startPath(fight.index + 1);
      if (a === 'newgen') startGen(Object.assign({}, fight.gen.opts, { seed: 0 }));
      if (a === 'restart') restart();
      if (a === 'quit') toMenu();
    },
    back: toMenu,
  };
}

function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toast.tm);
  toast.tm = setTimeout(() => { t.hidden = true; }, 2600);
}

// ---------------------------------------------------------------- бой
function begin(fighters, theme, meta, maxAttackers = 1) {
  sound.ensure();
  world = new World({ enemies: fighters, settings: simSettings(settings), seed: (Math.random() * 1e9) | 0, maxAttackers });
  renderer.hudOff = false;
  renderer.setWorld(world, theme, settings, meta);
  mode = 'fight';
  acc = 0;
  resultShown = false;
  hide();
  sound.startDrone(fighters.some((f) => f.boss) || meta.boss);
  if (touchWanted()) phoneScreen();
}

function startPath(i) {
  const def = ENEMIES[i];
  fight = { kind: 'path', index: i, name: def.name };
  pathFocus = i;
  begin(fightersFor(def), THEMES[def.theme], { title: def.name, subtitle: def.title, boss: def.boss });
}

function startGen(opts) {
  const g = generate(opts);
  progress.gen = { opts: g.opts, name: g.name };
  saveProgress(progress);
  fight = { kind: 'gen', gen: g, name: g.name };
  begin(g.fighters, THEMES[g.theme], { title: g.name, subtitle: `Испытание · сложность ${g.opts.difficulty} · зерно ${g.seed}`, boss: g.opts.boss }, g.maxAttackers);
}

function restart() {
  if (fight.kind === 'path') startPath(fight.index);
  else startGen(fight.gen.opts);
}

function pause() {
  mode = 'paused';
  show(pauseScreen);
}

function resume() {
  mode = 'fight';
  hide();
}

function toMenu() {
  mode = 'menu';
  sound.stopDrone();
  attractWorld();
  show(titleScreen);
}

function finish(win) {
  resultShown = true;
  mode = 'result';
  if (win) {
    sound.play('victory');
    if (fight.kind === 'path') {
      const id = ENEMIES[fight.index].id;
      const prev = progress.beaten[id];
      progress.beaten[id] = { best: prev ? Math.min(prev.best, world.stats.time) : world.stats.time };
    }
  } else progress.deaths = (progress.deaths || 0) + 1;
  saveProgress(progress);
  sound.stopDrone();
  show(() => resultScreen(win));
}

// ---------------------------------------------------------------- телефон
const touch = new TouchControls();
input.touch = touch;
touch.onUse = () => { sound.ensure(); input.lastDevice = 'touch'; };
touch.onPause = () => { if (mode === 'fight') pause(); };

function touchWanted() {
  if (settings.touch === 'on') return true;
  if (settings.touch === 'off') return false;
  return hasTouch() && input.lastDevice === 'touch';
}

// На телефоне бой — во весь экран и горизонтально, если браузер позволит
function phoneScreen() {
  const d = document.documentElement;
  if (!document.fullscreenElement && d.requestFullscreen && !matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) {
    d.requestFullscreen({ navigationUI: 'hide' }).then(() => lockLandscape()).catch(() => {});
  } else lockLandscape();
  if (window.innerHeight > window.innerWidth) toast('Удобнее держать телефон горизонтально');
}

function lockLandscape() {
  try {
    const o = window.screen && window.screen.orientation;
    if (o && o.lock) o.lock('landscape').catch(() => {});
  } catch { /* не поддерживается */ }
}

// ---------------------------------------------------------------- события → звук, вибрация
function handleEvents() {
  for (const ev of world.events) {
    renderer.onEvent(ev);
    const rum = settings.rumble ? (a, b, ms) => input.rumble(a, b, ms) : () => {};
    switch (ev.type) {
      case 'swing': sound.play(ev.heavy ? 'heavySwing' : 'swing'); break;
      case 'eswing': sound.play('eswing', ev); break;
      case 'ehurt': sound.play(ev.crit ? 'crit' : 'hit'); rum(ev.crit ? 0.7 : 0.15, ev.crit ? 0.7 : 0.35, ev.crit ? 200 : 50); break;
      case 'hurt': sound.play('hurt'); rum(0.8, 0.4, 180); break;
      case 'block': case 'eblock': sound.play('block'); rum(0.25, 0.3, 60); break;
      case 'parry': case 'eparry': sound.play('parry'); rum(0.3, 0.8, 90); break;
      case 'perfectDodge': sound.play('perfect'); rum(0.15, 0.5, 120); break;
      case 'roll': case 'evade': sound.play('roll'); break;
      case 'jump': sound.play('jump'); break;
      case 'drink': sound.play('drink'); break;
      case 'healed': sound.play('heal'); break;
      case 'noFlask': sound.play('noFlask'); break;
      case 'guardBreak': sound.play('guardBreak'); rum(1, 0.6, 250); break;
      case 'postureBreak': sound.play('postureBreak'); rum(0.5, 0.5, 200); break;
      case 'peril': if (settings.perilHints) sound.play('peril'); break;
      case 'shoot': sound.play(ev.kind === 'arrow' || ev.kind === 'knife' ? 'arrow' : 'fire'); break;
      case 'erupt': sound.play(ev.kind === 'lightning' ? 'lightning' : 'fire'); break;
      case 'slam': sound.play('slam'); rum(0.6, 0.3, 150); break;
      case 'roar': sound.play('roar'); rum(0.5, 0.2, 400); break;
      case 'blink': sound.play('blink'); break;
      case 'kill': sound.play('kill'); break;
      case 'playerDeath': sound.play('death'); rum(1, 1, 500); break;
      case 'phase': sound.play('phase'); rum(0.6, 0.3, 500); break;
    }
  }
  world.events.length = 0;
}

// ---------------------------------------------------------------- цикл
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const inp = input.poll(dt);
  const pr = inp.pressed;
  if (inp.pressed && Object.keys(pr).some((k) => k !== 'nav' && pr[k])) sound.ensure();
  $('padinfo').textContent = input.padName ? '🎮 ' + input.padName.replace(/\(.*?\)/g, '').slice(0, 40) : '';

  const showTouch = mode === 'fight' && touchWanted();
  touch.setStyle(settings.touchStyle);
  touch.show(showTouch);
  touch.vibrate = settings.rumble;
  touch.update(world);
  renderer.touchHud = showTouch;
  renderer.hintLabels = input.lastDevice === 'touch' ? { parry: 'Блок', dodge: 'Уворот' } : input.lastDevice === 'kb' ? { parry: 'L', dodge: '␣' } : null;
  document.body.classList.toggle('touching', showTouch);

  if (mode === 'fight') {
    if (pr.pause) pause();
    else {
      acc += dt * (settings.gameSpeed / 100);
      let first = true;
      let n = 0;
      while (acc >= STEP && n < 20) {
        world.step(STEP, { moveX: inp.moveX, moveY: inp.moveY, aimX: inp.aimX, aimY: inp.aimY, held: inp.held, pressed: first ? pr : {} });
        first = false;
        acc -= STEP;
        n++;
      }
      handleEvents();
      if (world.result && !resultShown) finish(world.result === 'win');
    }
  } else if (screen) {
    menuInput(inp, dt);
  }
  renderer.draw(mode === 'paused' ? 0 : dt);
  requestAnimationFrame(frame);
}

function menuInput(inp, dt) {
  const s = screen;
  if (s.tick) s.tick(dt, inp);
  if (s.noNavBack) return;
  const pr = inp.pressed, nav = pr.nav || {};
  if (nav.up) { setFocus(s, s.focus - 1); sound.play('ui'); }
  else if (nav.down) { setFocus(s, s.focus + 1); sound.play('ui'); }
  else if (nav.left || nav.right) {
    const it = s.items[s.focus];
    if (s.adjust && it) s.adjust(it, nav.left ? -1 : 1);
  }
  if (pr.confirm) {
    const it = s.items[s.focus];
    if (it) activate(s, it);
  } else if (pr.back || pr.pause) {
    if (s.back) { sound.play('ui'); s.back(); }
  }
}

window.addEventListener('resize', () => renderer.resize());

// служебный доступ для отладки и тестов в браузере
window.__ashblade = { get world() { return world; }, startPath, startGen, renderer, get mode() { return mode; } };

attractWorld();
show(titleScreen);
requestAnimationFrame(frame);

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
