// Ввод: геймпад (раскладка Xbox, стандартная для браузера) и клавиатура.
// Кнопки standard mapping: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 View, 9 Menu, 10 LS, 11 RS, 12-15 крестовина.
// Оси: 0/1 — левый стик, 2/3 — правый.

const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

const KEYMAP = {
  light: ['KeyJ'],
  heavy: ['KeyK'],
  block: ['KeyL', 'ShiftLeft', 'ShiftRight'],
  dodge: ['Space'],
  heal: ['KeyE', 'KeyH'],
  jump: ['KeyF'],
  lock: ['KeyQ', 'KeyR'],
  lockNext: ['Tab'],
  pause: ['Escape', 'KeyP'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  confirm: ['Enter', 'Space', 'KeyJ'],
  back: ['Escape', 'Backspace'],
};

const PADMAP = {
  light: [PAD.RB], heavy: [PAD.RT], block: [PAD.LB], dodge: [PAD.B], heal: [PAD.Y], jump: [PAD.A], lock: [PAD.RS],
  pause: [PAD.MENU], view: [PAD.VIEW],
  up: [PAD.UP], down: [PAD.DOWN], left: [PAD.LEFT], right: [PAD.RIGHT],
  confirm: [PAD.A], back: [PAD.B],
};

export class Input {
  constructor(target = window) {
    this.keys = new Set();
    this.keyPressed = new Set();
    this.prevPad = [];
    this.lastDevice = 'kb';
    this.padName = '';
    this.navRepeat = { dir: null, t: 0 };
    this.state = { moveX: 0, moveY: 0, aimX: 0, aimY: 0, held: {}, pressed: {} };
    this.rest = {};
    this.activePad = null;
    this.padCount = 0;
    this.padButtons = [];
    this.onConnect = null;
    this.touch = null; // сенсорные кнопки (js/touch.js), если есть
    target.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.lastDevice = 'touch'; }, true);
    target.addEventListener('gamepadconnected', (e) => {
      if (this.onConnect) this.onConnect(e.gamepad, true);
    });
    target.addEventListener('gamepaddisconnected', (e) => {
      delete this.rest[e.gamepad.index];
      if (this.onConnect) this.onConnect(e.gamepad, false);
    });
    target.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      this.keyPressed.add(e.code);
      this.lastDevice = 'kb';
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    target.addEventListener('keyup', (e) => this.keys.delete(e.code));
    target.addEventListener('blur', () => this.keys.clear());
  }

  // Все подключённые геймпады. Бывает, что их несколько (виртуальный от Steam, датчики),
  // поэтому опрашиваем все и складываем нажатия.
  pads() {
    let list = [];
    try {
      list = navigator.getGamepads ? [...navigator.getGamepads()] : [];
    } catch { /* браузер запретил доступ */ }
    return list.filter((p) => p && p.connected);
  }

  pad() {
    const list = this.pads();
    return list.find((p) => p.index === this.activePad) || list[0] || null;
  }

  // Привести кнопки к раскладке Xbox (standard mapping): массив из 17 «нажато ли».
  normalize(p) {
    const b = p.buttons, ax = p.axes;
    const pr = (i) => !!(b[i] && (b[i].pressed || b[i].value > 0.5));
    const out = new Array(17).fill(false);
    if (p.mapping === 'standard') {
      for (let i = 0; i < Math.min(17, b.length); i++) out[i] = i === PAD.LT || i === PAD.RT ? b[i].value > 0.45 || b[i].pressed : pr(i);
      return { btn: out, lx: ax[0] || 0, ly: ax[1] || 0, rx: ax[2] || 0, ry: ax[3] || 0 };
    }
    // Нестандартная раскладка (часто Firefox на Linux, xpad): A B X Y LB RB View Menu Xbox LS RS,
    // курки — оси 2 и 5 (в покое −1), крестовина — оси 6 и 7.
    for (let i = 0; i < 6; i++) out[i] = pr(i);
    // курки-оси узнаём по тому, что в покое обе оси около −1
    if (ax.length >= 6 && ax[2] < -0.9 && ax[5] < -0.9) this.rest[p.index] = true;
    const trigAxes = !!this.rest[p.index];
    if (trigAxes) {
      out[PAD.LT] = ax[2] > -0.1;
      out[PAD.RT] = ax[5] > -0.1;
      out[PAD.VIEW] = pr(6);
      out[PAD.MENU] = pr(7);
      out[PAD.LS] = pr(9);
      out[PAD.RS] = pr(10);
    } else {
      out[PAD.LT] = pr(6);
      out[PAD.RT] = pr(7);
      out[PAD.VIEW] = pr(8);
      out[PAD.MENU] = pr(9);
      out[PAD.LS] = pr(10);
      out[PAD.RS] = pr(11);
    }
    for (let i = 12; i < 16; i++) if (b.length > i) out[i] = out[i] || pr(i);
    if (ax.length >= 8) {
      out[PAD.LEFT] ||= ax[6] < -0.5;
      out[PAD.RIGHT] ||= ax[6] > 0.5;
      out[PAD.UP] ||= ax[7] < -0.5;
      out[PAD.DOWN] ||= ax[7] > 0.5;
    }
    // правый стик: при курках-осях — оси 3 и 4, иначе 2 и 3
    const rx = trigAxes ? ax[3] || 0 : ax[2] || 0, ry = trigAxes ? ax[4] || 0 : ax[3] || 0;
    return { btn: out, lx: ax[0] || 0, ly: ax[1] || 0, rx, ry };
  }

  // Опрос раз в кадр. dt — реальное время кадра (для повтора навигации стиком).
  poll(dt) {
    const pressed = {}, held = {};
    let moveX = 0, moveY = 0, aimX = 0, aimY = 0;
    for (const [act, codes] of Object.entries(KEYMAP)) {
      for (const c of codes) {
        if (this.keys.has(c)) held[act] = true;
        if (this.keyPressed.has(c)) pressed[act] = true;
      }
    }
    this.keyPressed.clear();
    if (pressed.lockNext) pressed.lockNext = held.left ? -1 : 1;
    if (held.left) moveX -= 1;
    if (held.right) moveX += 1;
    if (held.up) moveY -= 1;
    if (held.down) moveY += 1;

    const list = this.pads();
    this.padCount = list.length;
    if (list.length) {
      const now = new Array(17).fill(false);
      let lx = 0, ly = 0, rx = 0, ry = 0;
      for (const p of list) {
        const n = this.normalize(p);
        const active = n.btn.some((x) => x) || Math.abs(n.lx) > 0.5 || Math.abs(n.ly) > 0.5;
        if (active) this.activePad = p.index;
        n.btn.forEach((v, i) => { if (v) now[i] = true; });
        if (Math.abs(n.lx) > Math.abs(lx)) lx = n.lx;
        if (Math.abs(n.ly) > Math.abs(ly)) ly = n.ly;
        if (Math.hypot(n.rx, n.ry) > Math.hypot(rx, ry)) { rx = n.rx; ry = n.ry; }
      }
      const cur = this.pad();
      this.padName = cur ? cur.id : '';
      let any = false;
      for (const [act, idx] of Object.entries(PADMAP)) {
        for (const i of idx) {
          if (now[i]) held[act] = true;
          if (now[i] && !this.prevPad[i]) { pressed[act] = true; any = true; }
        }
      }
      this.prevPad = now;
      this.padButtons = now;
      // в бою — весь вектор стика; в меню — только уверенные наклоны
      if (Math.hypot(lx, ly) > 0.2) { moveX = lx; moveY = ly; any = true; }
      aimX = rx; aimY = ry;
      // флик правым стиком при захвате — сменить цель
      const rl = Math.hypot(rx, ry);
      if (rl > 0.85 && !this.flick) {
        this.flick = true;
        pressed.lockNext = rx >= 0 ? 1 : -1;
        any = true;
      } else if (rl < 0.35) this.flick = false;
      if (held.left) moveX = -1;
      if (held.right) moveX = 1;
      if (held.up) moveY = -1;
      if (held.down) moveY = 1;
      if (any) this.lastDevice = 'pad';
    } else {
      this.padName = '';
      this.prevPad = [];
    }

    // сенсорные кнопки
    if (this.touch && this.touch.visible) {
      const t = this.touch.read();
      for (const k in t.held) if (t.held[k]) held[k] = true;
      for (const k in t.pressed) if (t.pressed[k]) pressed[k] = k === 'lockNext' ? 1 : true;
      if (Math.hypot(t.mx, t.my) > 0.12) { moveX = t.mx; moveY = t.my; }
    }

    // навигация по меню стиком с автоповтором
    const dir = moveY < -0.5 && Math.abs(moveY) >= Math.abs(moveX) ? 'up' : moveY > 0.5 && Math.abs(moveY) >= Math.abs(moveX) ? 'down' : moveX < -0.5 ? 'left' : moveX > 0.5 ? 'right' : null;
    pressed.nav = {};
    if (dir) {
      if (this.navRepeat.dir !== dir) {
        this.navRepeat = { dir, t: 0.38 };
        pressed.nav[dir] = true;
      } else {
        this.navRepeat.t -= dt;
        if (this.navRepeat.t <= 0) {
          this.navRepeat.t = 0.11;
          pressed.nav[dir] = true;
        }
      }
    } else this.navRepeat = { dir: null, t: 0 };

    const ml = Math.hypot(moveX, moveY);
    if (ml > 1) { moveX /= ml; moveY /= ml; }
    this.state = { moveX, moveY, aimX, aimY, held, pressed };
    return this.state;
  }

  rumble(strong, weak, ms) {
    const p = this.pad();
    const a = p && p.vibrationActuator;
    if (a && a.playEffect) {
      a.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(() => {});
    }
  }
}

// Подписи кнопок для подсказок
export const LABELS = {
  pad: { light: 'RB', heavy: 'RT', block: 'LB', dodge: 'B', heal: 'Y', jump: 'A', lock: 'R3 (нажать правый стик)', lockNext: 'правый стик вбок', pause: '☰', confirm: 'A', back: 'B', move: 'левый стик' },
  touch: { light: 'Удар', heavy: 'Сильный', block: 'Блок', dodge: 'Уворот', heal: 'держать палец слева на месте', jump: 'Прыжок', lock: 'двойной тап слева', lockNext: '⇄', pause: '❚❚', confirm: 'Нажать', back: '← Назад', move: 'палец слева' },
  kb: { light: 'J', heavy: 'K', block: 'L / Shift', dodge: 'Пробел', heal: 'E', jump: 'F', lock: 'Q', lockNext: 'Tab', pause: 'Esc', confirm: 'Enter', back: 'Esc', move: 'W A S D' },
};
