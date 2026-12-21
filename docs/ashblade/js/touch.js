// Сенсорное управление для телефона: плавающий стик слева, кнопки действий справа, пауза сверху.
// Кнопки повторяют геймпад: Удар — RB, Сильный — RT, Блок — LB (нажать вовремя — парирование),
// Уворот — B, Фляга — Y, Прыжок — A, Цель — R3, ⇄ — сменить цель.
// Двойной тап по левой половине — захват цели, палец слева держать на месте — фляга (в обоих режимах).
// Режим «жесты»: вместо кнопок действий — правая половина экрана. Тап — удар, держать — сильный удар,
// провести вниз — уворот, вправо — парирование (не отпускать — блок), влево — фляга, вверх — прыжок.

const GESTURE = { move: 0.07, hold: 0.28, heal: 0.6, still: 0.05 }; // порог сдвига (доля меньшей стороны экрана), время «держать», с

const BUTTONS = [
  { act: 'light', label: 'Удар', cls: 'big' },
  { act: 'heavy', label: 'Сильный' },
  { act: 'block', label: 'Блок' },
  { act: 'dodge', label: 'Уворот' },
  { act: 'heal', label: 'Фляга', cls: 'small' },
  { act: 'jump', label: 'Прыжок', cls: 'small' },
  { act: 'lock', label: 'Цель', cls: 'small' },
  { act: 'lockNext', label: '⇄', cls: 'small' },
];

const capture = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch { /* указатель уже отпущен */ } };

export const hasTouch = () => typeof navigator !== 'undefined' && (navigator.maxTouchPoints > 0 || 'ontouchstart' in window);

export class TouchControls {
  constructor() {
    this.held = {};
    this.queue = {};
    this.mx = 0; this.my = 0;
    this.visible = false;
    this.onUse = null;     // любое касание — разбудить звук
    this.onPause = null;
    this.stick = null;     // { id, x0, y0 }
    const root = this.root = document.createElement('div');
    root.id = 'touch';
    root.hidden = true;
    root.innerHTML = `<div class="tzone"></div><div class="tgzone"></div><div class="tstick"><div class="tknob"></div></div>
      <div class="tlegend">слева: двойной тап — цель, держать на месте — фляга<br>тап — удар · держать — сильный<br>↓ уворот · → парирование, держать — блок<br>↑ прыжок · ← тоже фляга</div>
      <div class="tfx"></div>
      ${BUTTONS.map((b) => `<button class="tbtn ${b.cls || ''}" data-act="${b.act}">${b.label}</button>`).join('')}
      <button class="tpause" aria-label="Пауза">❚❚</button>`;
    document.body.appendChild(root);
    this.base = root.querySelector('.tstick');
    this.knob = root.querySelector('.tknob');
    this.style = 'buttons';
    this.fx = root.querySelector('.tfx');
    this.btns = {};
    for (const el of root.querySelectorAll('.tbtn')) this.btns[el.dataset.act] = el;

    const zone = root.querySelector('.tzone');
    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.use();
      if (this.stick) return;
      capture(zone, e);
      // двойной тап слева — захват цели
      const now = performance.now(), lt = this.lastTap;
      let lockNow = false;
      const near = Math.min(window.innerWidth, window.innerHeight) * 0.15;
      if (lt && now - lt.t < 320 && Math.hypot(e.clientX - lt.x, e.clientY - lt.y) < near) {
        this.lastTap = null;
        this.queue.lock = true;
        lockNow = true;
        if (navigator.vibrate && this.vibrate) navigator.vibrate(12);
        this.flash(e.clientX, e.clientY, 'Цель');
      }
      this.stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, sx: e.clientX, sy: e.clientY, t0: now, far: 0, lock: lockNow };
      this.base.style.left = e.clientX + 'px';
      this.base.style.top = e.clientY + 'px';
      this.base.classList.add('on');
      this.moveKnob(e.clientX, e.clientY);
      // держать на месте — фляга; кольцо вокруг стика заполняется, сдвинуть палец — отмена
      if (!lockNow) {
        this.base.classList.add('charging');
        const st = this.stick;
        st.healTimer = setTimeout(() => {
          if (this.stick !== st) return;
          this.base.classList.remove('charging');
          this.queue.heal = true;
          if (navigator.vibrate && this.vibrate) navigator.vibrate(12);
          this.flash(st.sx, st.sy, 'Фляга');
        }, GESTURE.heal * 1000);
      }
    });
    zone.addEventListener('pointermove', (e) => {
      if (this.stick && e.pointerId === this.stick.id) this.moveKnob(e.clientX, e.clientY);
    });
    const end = (e) => {
      if (!this.stick || e.pointerId !== this.stick.id) return;
      const st = this.stick, now = performance.now();
      const short = now - st.t0 < 220 && st.far < Math.min(window.innerWidth, window.innerHeight) * 0.05;
      this.lastTap = short && !st.lock ? { t: now, x: st.sx, y: st.sy } : null;
      clearTimeout(st.healTimer);
      this.base.classList.remove('charging');
      this.stick = null;
      this.mx = 0; this.my = 0;
      this.base.classList.remove('on');
      this.knob.style.transform = '';
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);

    for (const [act, el] of Object.entries(this.btns)) {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.use();
        capture(el, e);
        el.classList.add('down');
        this.held[act] = true;
        this.queue[act] = true;
        if (navigator.vibrate && this.vibrate) navigator.vibrate(8);
      });
      const up = () => { el.classList.remove('down'); this.held[act] = false; };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', up);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    this.initGestures(root.querySelector('.tgzone'));
    root.querySelector('.tpause').addEventListener('click', (e) => {
      e.preventDefault();
      this.use();
      if (this.onPause) this.onPause();
    });
  }

  setStyle(style) {
    if (style === this.style) return;
    this.style = style;
    this.root.classList.toggle('gest', style === 'gestures');
    this.reset();
  }

  // Жесты на правой половине. Решение принимается один раз за касание.
  initGestures(zone) {
    let g = null;
    const fire = (act, label, hold) => {
      g.done = true;
      this.queue[act] = true;
      if (hold) { this.held[act] = true; g.holdAct = act; }
      if (navigator.vibrate && this.vibrate) navigator.vibrate(8);
      this.flash(g.x, g.y, label);
    };
    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.use();
      if (g) return; // второй палец справа не считаем
      capture(zone, e);
      g = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), done: false };
      g.timer = setTimeout(() => { if (g && !g.done) fire('heavy', 'Сильный'); }, GESTURE.hold * 1000);
    });
    zone.addEventListener('pointermove', (e) => {
      if (!g || e.pointerId !== g.id) return;
      g.x = e.clientX; g.y = e.clientY;
      if (g.done) return;
      const dx = g.x - g.x0, dy = g.y - g.y0;
      const th = Math.min(window.innerWidth, window.innerHeight) * GESTURE.move;
      if (Math.hypot(dx, dy) < th) return;
      clearTimeout(g.timer);
      if (Math.abs(dy) > Math.abs(dx)) {
        if (dy > 0) fire('dodge', 'Уворот');
        else fire('jump', 'Прыжок');
      } else if (dx > 0) fire('block', 'Парирование', true);
      else fire('heal', 'Фляга');
    });
    const end = (e) => {
      if (!g || e.pointerId !== g.id) return;
      clearTimeout(g.timer);
      if (!g.done && e.type === 'pointerup') fire('light', 'Удар');
      if (g.holdAct) this.held[g.holdAct] = false;
      g = null;
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
    this.dropGesture = () => { if (g) clearTimeout(g.timer); g = null; };
  }

  // короткая подпись под пальцем: что сработало
  flash(x, y, text) {
    const d = document.createElement('div');
    d.className = 'tflash';
    d.textContent = text;
    d.style.left = x + 'px';
    d.style.top = y + 'px';
    this.fx.appendChild(d);
    setTimeout(() => d.remove(), 600);
  }

  use() {
    if (this.onUse) this.onUse();
  }

  radius() {
    return Math.max(40, Math.min(window.innerWidth, window.innerHeight) * 0.13);
  }

  moveKnob(x, y) {
    const R = this.radius();
    this.stick.far = Math.max(this.stick.far || 0, Math.hypot(x - this.stick.sx, y - this.stick.sy));
    if (this.stick.healTimer && this.stick.far > Math.min(window.innerWidth, window.innerHeight) * GESTURE.still) {
      clearTimeout(this.stick.healTimer);
      this.stick.healTimer = null;
      this.base.classList.remove('charging');
    }
    let dx = x - this.stick.x0, dy = y - this.stick.y0;
    const d = Math.hypot(dx, dy);
    // палец ушёл далеко — стик едет за ним
    if (d > R * 1.6) {
      this.stick.x0 = x - dx / d * R * 1.6;
      this.stick.y0 = y - dy / d * R * 1.6;
      this.base.style.left = this.stick.x0 + 'px';
      this.base.style.top = this.stick.y0 + 'px';
      dx = x - this.stick.x0; dy = y - this.stick.y0;
    }
    const k = Math.min(1, Math.hypot(dx, dy) / R);
    const a = Math.atan2(dy, dx);
    this.mx = Math.cos(a) * k;
    this.my = Math.sin(a) * k;
    this.knob.style.transform = `translate(${Math.cos(a) * k * R}px, ${Math.sin(a) * k * R}px)`;
  }

  show(v) {
    if (v === this.visible) return;
    this.visible = v;
    this.root.hidden = !v;
    if (!v) this.reset();
  }

  reset() {
    if (this.dropGesture) this.dropGesture();
    this.held = {};
    this.queue = {};
    this.mx = 0; this.my = 0;
    if (this.stick) clearTimeout(this.stick.healTimer);
    this.stick = null;
    this.base.classList.remove('on', 'charging');
    for (const el of Object.values(this.btns)) el.classList.remove('down');
  }

  // что показать: кнопку смены цели — только при захвате и нескольких противниках
  update(world) {
    if (!this.visible || !world) return;
    const p = world.player;
    const alive = world.enemies.filter((e) => e.state !== 'dead').length;
    this.btns.lockNext.hidden = !(p.lock && alive > 1);
    this.btns.lock.classList.toggle('active', !!p.lock);
    this.btns.heal.textContent = 'Фляга ' + p.flasks;
  }

  // Забрать нажатия за кадр
  read() {
    const pressed = this.queue;
    this.queue = {};
    return { mx: this.mx, my: this.my, held: this.held, pressed };
  }
}
