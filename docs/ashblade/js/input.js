// Ввод: геймпад (раскладка Xbox, стандартная для браузера) и клавиатура.
// Кнопки standard mapping: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 View, 9 Menu, 12-15 крестовина.

const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

const KEYMAP = {
  light: ['KeyJ'],
  heavy: ['KeyK'],
  block: ['KeyL', 'ShiftLeft', 'ShiftRight'],
  dodge: ['Space'],
  heal: ['KeyE', 'KeyH'],
  jump: ['KeyW', 'ArrowUp'],
  pause: ['Escape', 'KeyP'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  confirm: ['Enter', 'Space', 'KeyJ'],
  back: ['Escape', 'Backspace'],
};

const PADMAP = {
  light: [PAD.RB], heavy: [PAD.RT], block: [PAD.LB], dodge: [PAD.B], heal: [PAD.Y], jump: [PAD.A],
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
    this.state = { moveX: 0, held: {}, pressed: {} };
    target.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      this.keyPressed.add(e.code);
      this.lastDevice = 'kb';
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    target.addEventListener('keyup', (e) => this.keys.delete(e.code));
    target.addEventListener('blur', () => this.keys.clear());
  }

  pad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) if (p && p.connected) return p;
    return null;
  }

  // Опрос раз в кадр. dt — реальное время кадра (для повтора навигации стиком).
  poll(dt) {
    const pressed = {}, held = {};
    let moveX = 0, moveY = 0;
    for (const [act, codes] of Object.entries(KEYMAP)) {
      for (const c of codes) {
        if (this.keys.has(c)) held[act] = true;
        if (this.keyPressed.has(c)) pressed[act] = true;
      }
    }
    this.keyPressed.clear();
    if (held.left) moveX -= 1;
    if (held.right) moveX += 1;
    if (held.up) moveY -= 1;
    if (held.down) moveY += 1;

    const p = this.pad();
    if (p) {
      this.padName = p.id;
      const btn = (i) => {
        const b = p.buttons[i];
        if (!b) return false;
        return i === PAD.LT || i === PAD.RT ? b.value > 0.45 : b.pressed;
      };
      const now = p.buttons.map((_, i) => btn(i));
      let any = false;
      for (const [act, idx] of Object.entries(PADMAP)) {
        for (const i of idx) {
          if (now[i]) held[act] = true;
          if (now[i] && !this.prevPad[i]) { pressed[act] = true; any = true; }
        }
      }
      this.prevPad = now;
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
      if (Math.abs(ax) > 0.25) { moveX = ax; any = true; }
      if (Math.abs(ay) > 0.5) moveY = ay;
      if (held.left) moveX = -1;
      if (held.right) moveX = 1;
      if (held.up) moveY = -1;
      if (held.down) moveY = 1;
      if (any) this.lastDevice = 'pad';
    }

    // навигация по меню стиком с автоповтором
    const dir = moveY < -0.5 ? 'up' : moveY > 0.5 ? 'down' : moveX < -0.5 ? 'left' : moveX > 0.5 ? 'right' : null;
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

    this.state = { moveX: Math.max(-1, Math.min(1, moveX)), moveY, held, pressed };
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
  pad: { light: 'RB', heavy: 'RT', block: 'LB', dodge: 'B', heal: 'Y', jump: 'A', pause: '☰', confirm: 'A', back: 'B', move: 'Стик' },
  kb: { light: 'J', heavy: 'K', block: 'L / Shift', dodge: 'Пробел', heal: 'E', jump: 'W', pause: 'Esc', confirm: 'Enter', back: 'Esc', move: 'A / D' },
};
