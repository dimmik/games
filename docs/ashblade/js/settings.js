// Настройки игры и прогресс; хранятся в localStorage.

const KEY = 'ashblade.settings.v1';
const PKEY = 'ashblade.progress.v1';

export const SETTINGS_SPEC = [
  { key: 'parryWindow', label: 'Окно парирования', type: 'range', min: 60, max: 400, step: 10, unit: 'мс', def: 170,
    help: 'Сколько времени до удара нажатие LB ещё считается парированием.' },
  { key: 'dodgeWindow', label: 'Окно точного уклонения', type: 'range', min: 60, max: 400, step: 10, unit: 'мс', def: 150,
    help: 'Сколько времени до удара нажатие B ещё считается уклонением в последний момент.' },
  { key: 'parryHints', label: 'Подсказка «пора парировать»', type: 'bool', def: false,
    help: 'Золотое кольцо вокруг героя, пока нажатие LB сработает как парирование.' },
  { key: 'dodgeHints', label: 'Подсказка «пора уклоняться»', type: 'bool', def: false,
    help: 'Голубое кольцо, пока нажатие B даст точное уклонение.' },
  { key: 'perilHints', label: 'Знак опасной атаки', type: 'bool', def: true,
    help: 'Красный знак над врагом перед атакой, которую нельзя блокировать и парировать.' },
  { key: 'damageTaken', label: 'Урон по герою', type: 'range', min: 25, max: 200, step: 5, unit: '%', def: 100 },
  { key: 'gameSpeed', label: 'Скорость игры', type: 'range', min: 50, max: 120, step: 5, unit: '%', def: 100,
    help: 'Меньше — всё медленнее, проще успевать.' },
  { key: 'flasks', label: 'Фляг лечения', type: 'range', min: 0, max: 9, step: 1, unit: '', def: 3 },
  { key: 'staminaCost', label: 'Расход выносливости', type: 'range', min: 25, max: 200, step: 5, unit: '%', def: 100 },
  { key: 'damageNumbers', label: 'Числа урона', type: 'bool', def: true },
  { key: 'screenShake', label: 'Тряска экрана', type: 'bool', def: true },
  { key: 'rumble', label: 'Вибрация геймпада', type: 'bool', def: true },
  { key: 'touch', label: 'Кнопки на экране', type: 'choice', def: 'auto', options: [['auto', 'сами'], ['on', 'всегда'], ['off', 'нет']],
    help: '«Сами» — появляются в бою, если играете пальцами, и прячутся, когда нажат геймпад.' },
  { key: 'touchStyle', label: 'Действия пальцем', type: 'choice', def: 'gestures', options: [['gestures', 'жесты'], ['buttons', 'кнопки']],
    help: 'Жесты — правая половина экрана: тап — удар, держать — сильный, вниз — уворот, вправо — парирование (не отпускать — блок), вверх — прыжок. Слева: двойной тап — цель, палец держать на месте — фляга.' },
  { key: 'sfx', label: 'Громкость звуков', type: 'range', min: 0, max: 100, step: 5, unit: '%', def: 70 },
  { key: 'music', label: 'Громкость фона', type: 'range', min: 0, max: 100, step: 5, unit: '%', def: 40 },
  { key: 'unlockAll', label: 'Все противники открыты', type: 'bool', def: false,
    help: 'Иначе следующий противник открывается после победы над предыдущим.' },
];

export function defaultSettings() {
  const s = {};
  for (const it of SETTINGS_SPEC) s[it.key] = it.def;
  return s;
}

function storage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadSettings() {
  const s = defaultSettings();
  const st = storage();
  if (st) {
    try {
      const saved = JSON.parse(st.getItem(KEY) || '{}');
      // до версии настроек 2 «Действия пальцем» не выбирали — берём новое умолчание (жесты)
      if (!(saved._v >= 2)) delete saved.touchStyle;
      Object.assign(s, saved);
    } catch { /* испорченные данные — берём умолчания */ }
  }
  return s;
}

export function saveSettings(s) {
  const st = storage();
  if (st) st.setItem(KEY, JSON.stringify(Object.assign({}, s, { _v: 2 })));
}

export function loadProgress() {
  const p = { beaten: {}, deaths: 0, gen: null };
  const st = storage();
  if (st) {
    try {
      Object.assign(p, JSON.parse(st.getItem(PKEY) || '{}'));
    } catch { /* пусто */ }
  }
  return p;
}

export function saveProgress(p) {
  const st = storage();
  if (st) st.setItem(PKEY, JSON.stringify(p));
}

// Настройки, которые нужны симуляции боя, в её единицах.
export function simSettings(s) {
  return {
    parryWindow: s.parryWindow / 1000,
    dodgeWindow: s.dodgeWindow / 1000,
    damageTaken: s.damageTaken / 100,
    staminaCost: s.staminaCost / 100,
    flasks: s.flasks,
  };
}
