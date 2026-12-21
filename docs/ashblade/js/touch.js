// Сенсорное управление для телефона: плавающий стик слева, кнопки действий справа, пауза сверху.
// Кнопки повторяют геймпад: Удар — RB, Сильный — RT, Блок — LB (нажать вовремя — парирование),
// Уворот — B, Фляга — Y, Прыжок — A, Цель — R3, ⇄ — сменить цель.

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
    root.innerHTML = `<div class="tzone"></div><div class="tstick"><div class="tknob"></div></div>
      ${BUTTONS.map((b) => `<button class="tbtn ${b.cls || ''}" data-act="${b.act}">${b.label}</button>`).join('')}
      <button class="tpause" aria-label="Пауза">❚❚</button>`;
    document.body.appendChild(root);
    this.base = root.querySelector('.tstick');
    this.knob = root.querySelector('.tknob');
    this.btns = {};
    for (const el of root.querySelectorAll('.tbtn')) this.btns[el.dataset.act] = el;

    const zone = root.querySelector('.tzone');
    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.use();
      if (this.stick) return;
      zone.setPointerCapture(e.pointerId);
      this.stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY };
      this.base.style.left = e.clientX + 'px';
      this.base.style.top = e.clientY + 'px';
      this.base.classList.add('on');
      this.moveKnob(e.clientX, e.clientY);
    });
    zone.addEventListener('pointermove', (e) => {
      if (this.stick && e.pointerId === this.stick.id) this.moveKnob(e.clientX, e.clientY);
    });
    const end = (e) => {
      if (!this.stick || e.pointerId !== this.stick.id) return;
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
        el.setPointerCapture(e.pointerId);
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
    root.querySelector('.tpause').addEventListener('click', (e) => {
      e.preventDefault();
      this.use();
      if (this.onPause) this.onPause();
    });
  }

  use() {
    if (this.onUse) this.onUse();
  }

  radius() {
    return Math.max(40, Math.min(window.innerWidth, window.innerHeight) * 0.13);
  }

  moveKnob(x, y) {
    const R = this.radius();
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
    this.held = {};
    this.queue = {};
    this.mx = 0; this.my = 0;
    this.stick = null;
    this.base.classList.remove('on');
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
