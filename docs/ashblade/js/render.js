// Отрисовка боя сверху: камера, бойцы, эффекты, интерфейс поверх.
import { clamp, lerp, easeOut, shade } from './util.js';
import { buildScene, VIEW_H } from './scene.js';
import {
  STANCE, ANIMS, POSES, mergePose, lerpPose, drawHuman,
  BEAST_STANCE, BEAST_ANIMS, BEAST_POSES, lerpBeast, drawBeast,
} from './figures.js';
import { PL, stepArc } from './sim.js';

export const HERO_LOOK = {
  armor: '#8a8c94', cloth: '#3e4a5c', skin: '#c8a890', trim: '#d0a050', helm: 'hero', weapon: 'sword',
  cape: '#4a2e3e', eye: '#ffe0a0',
};

const TAU = Math.PI * 2;
const ZK = 0.6; // насколько высота поднимает фигуру на экране
const TWO_HAND = ['greatsword', 'spear', 'scythe', 'staff', 'club'];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.viewW = 1280;
    this.particles = [];
    this.texts = [];
    this.banners = [];
    this.shake = 0;
    this.flashRed = 0;
    this.flashWhite = 0;
    this.cam = { x: 0, y: 0, z: 1 };
    this.time = 0;
    this.scene = null;
    this.resize();
  }

  resize() {
    const cw = Math.max(320, window.innerWidth), ch = Math.max(200, window.innerHeight);
    const aspect = cw / ch;
    this.viewW = Math.round(clamp(VIEW_H * aspect, 560, 1700));
    const scale = Math.min(cw / this.viewW, ch / VIEW_H);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.viewW * scale * dpr);
    this.canvas.height = Math.round(VIEW_H * scale * dpr);
    this.pxScale = scale * dpr;
    this.canvas.style.width = Math.round(this.viewW * scale) + 'px';
    this.canvas.style.height = Math.round(VIEW_H * scale) + 'px';
  }

  setWorld(world, theme, settings, meta) {
    this.world = world;
    this.theme = theme;
    this.settings = settings;
    this.meta = meta || {};
    this.scene = buildScene(theme, world);
    this.particles = [];
    this.texts = [];
    this.banners = [];
    this.ambient = [];
    this.hpGhost = new Map();
    this.lockFx = 0;
    const p = world.player;
    this.cam = { x: p.x + 120, y: p.y, z: 1 };
    for (const e of [world.player, ...world.enemies]) e._rs = null;
    if (this.meta.title) this.banner(this.meta.title, this.meta.subtitle || '', 3.2, '#e8dcc8');
  }

  banner(text, sub, dur, color) {
    this.banners.push({ text, sub, t: 0, dur, color });
  }

  // ---------------------------------------------------------------- события → эффекты
  onEvent(ev) {
    const s = this.settings;
    const add = (o) => this.particles.push(o);
    // частицы: x, y — на земле, z — высота; g тянет z вниз
    const burst = (x, y, z, n, o) => {
      for (let i = 0; i < n; i++) {
        const a = (o.dir ?? 0) + (Math.random() - 0.5) * (o.spread ?? TAU);
        const sp = (o.speed || 300) * (0.4 + Math.random() * 0.8);
        add({
          kind: o.kind || 'spark', x, y, z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: (o.up ?? 0.5) * sp * Math.random(), g: o.g ?? 0,
          life: (o.life || 0.4) * (0.6 + Math.random() * 0.6), max: o.life || 0.4, size: o.size || 2, color: o.color || '#ffd080',
        });
      }
    };
    const ring = (x, y, r, color, life = 0.35, w = 3, z = 0) => add({ kind: 'ring', x, y, z, r0: 4, r1: r, life, max: life, color, w });
    const dust = (x, y, n, sp, size) => burst(x, y, 2, n, { kind: 'dust', color: shade(this.theme.groundTop, 0.2), speed: sp, life: 0.5, size, up: 0.1 });
    switch (ev.type) {
      case 'ehurt': {
        const away = (ev.from ?? 0) + Math.PI;
        burst(ev.x, ev.y, 50, ev.crit ? 26 : 10, { kind: 'blood', color: ev.enemy.def.body === 'beast' ? '#7a1010' : ev.enemy.def.ghost ? '#a0d0ff' : '#8a1414', speed: ev.crit ? 380 : 230, g: 900, life: 0.6, size: 3, dir: away, spread: 2.2 });
        burst(ev.x, ev.y, 50, 6, { kind: 'spark', color: '#ffffff', speed: 400, life: 0.15 });
        if (ev.crit) {
          ring(ev.x, ev.y, 90, '#ffe0a0', 0.4, 4);
          this.flashWhite = 0.25;
          this.addShake(10);
        } else this.addShake(ev.heavy ? 6 : 3);
        if (s.damageNumbers) this.text(ev.x, ev.y, ev.enemy.h + 10, Math.round(ev.dmg) + (ev.crit ? '!' : ''), ev.crit ? '#ffd060' : ev.counter ? '#90d0ff' : '#f0e0d0', ev.crit ? 26 : 18);
        ev.enemy._flash = 0.1;
        break;
      }
      case 'hurt':
        burst(ev.x, ev.y, 50, 12, { kind: 'blood', color: '#9a1010', speed: 260, g: 900, life: 0.6, size: 3 });
        this.flashRed = 0.5;
        this.addShake(ev.dmg > 25 ? 12 : 7);
        if (s.damageNumbers) this.text(ev.x, ev.y, 110, '−' + Math.round(ev.dmg), '#ff6050', 18);
        this.world.player._flash = 0.12;
        break;
      case 'parry':
        burst(ev.x, ev.y, 50, 28, { kind: 'spark', color: '#fff0b0', speed: 520, life: 0.35, size: 2.5 });
        ring(ev.x, ev.y, 70, '#ffe080', 0.3, 4, 40);
        ring(ev.x, ev.y, 120, '#ffffff', 0.45, 2, 40);
        this.flashWhite = 0.18;
        this.addShake(5);
        break;
      case 'eparry':
        burst(ev.x, ev.y, 50, 20, { kind: 'spark', color: '#c0e0ff', speed: 420, life: 0.3 });
        ring(ev.x, ev.y, 60, '#c0e0ff', 0.3, 3, 40);
        this.text(ev.x, ev.y, 90, 'Отбито', '#c0e0ff', 16);
        break;
      case 'block':
        burst(ev.x, ev.y, 50, 10, { kind: 'spark', color: '#ffb050', speed: 300, life: 0.25 });
        this.addShake(3);
        break;
      case 'eblock':
        burst(ev.x, ev.y, 50, 8, { kind: 'spark', color: '#ffb050', speed: 260, life: 0.25 });
        this.text(ev.x, ev.y, 90, 'Блок', '#d0c0a0', 14);
        break;
      case 'guardBreak':
        burst(ev.x, ev.y, 50, 18, { kind: 'spark', color: '#ff8040', speed: 380, life: 0.35 });
        ring(ev.x, ev.y, 80, '#ff6040', 0.35, 4);
        this.addShake(8);
        if (!ev.enemy) this.text(ev.x, ev.y, 110, 'Защита пробита', '#ff8060', 16);
        break;
      case 'postureBreak':
        ring(ev.x, ev.y, 110, '#ffd060', 0.5, 5);
        burst(ev.x, ev.y, 60, 24, { kind: 'spark', color: '#ffd060', speed: 420, life: 0.45 });
        this.text(ev.x, ev.y, ev.enemy.h + 20, 'Равновесие сломлено', '#ffd060', 18);
        this.addShake(8);
        break;
      case 'perfectDodge':
        ring(ev.x, ev.y, 100, '#80c8ff', 0.5, 3);
        burst(ev.x, ev.y, 30, 16, { kind: 'mote', color: '#a0d8ff', speed: 160, life: 0.6, size: 3 });
        this.text(ev.x, ev.y, 120, 'Точно!', '#a0d8ff', 18);
        break;
      case 'roll': dust(ev.x, ev.y, 8, 80, 8); break;
      case 'land': dust(ev.x, ev.y, 6, 70, 6); break;
      case 'evade': dust(ev.x, ev.y, 6, 70, 7); break;
      case 'slam':
        dust(ev.x, ev.y, 26, 260, 12);
        ring(ev.x, ev.y, ev.big ? 160 : 110, shade(this.theme.groundTop, 0.3), 0.5, 5);
        this.addShake(ev.big ? 14 : 9);
        break;
      case 'healed':
        burst(ev.x, ev.y, 40, 18, { kind: 'mote', color: '#ffe080', speed: 60, life: 0.9, size: 3, up: 1.5 });
        ring(ev.x, ev.y, 50, '#ffd070', 0.5, 2);
        break;
      case 'blink':
        burst(ev.x, ev.y, 40, 18, { kind: 'smoke', color: '#5a4a8a', speed: 110, life: 0.6, size: 14 });
        break;
      case 'erupt':
        if (ev.kind === 'lightning') { this.flashWhite = 0.2; this.addShake(6); }
        else this.addShake(4);
        burst(ev.x, ev.y, 10, 14, { kind: ev.kind === 'poison' ? 'smoke' : 'ember', color: hazardColor(ev.kind), speed: 200, life: 0.7, size: ev.kind === 'poison' ? 16 : 3, up: 2 });
        break;
      case 'fizzle':
        burst(ev.x, ev.y, 20, 8, { kind: 'ember', color: projColor(ev.kind), speed: 140, life: 0.4, size: 3 });
        break;
      case 'reflect':
        ring(ev.x, ev.y, 50, '#ffe080', 0.3, 3, 50);
        break;
      case 'roar':
        ring(ev.x, ev.y, 260, '#ffffff', 0.6, 4);
        ring(ev.x, ev.y, 180, '#ffffff', 0.45, 2);
        this.addShake(10);
        break;
      case 'phase':
        ring(ev.x, ev.y, 220, ev.enemy.aura || '#ff8040', 0.8, 6);
        burst(ev.x, ev.y, 60, 40, { kind: 'ember', color: ev.enemy.def.phases[ev.enemy.bossPhase]?.aura || '#ff8040', speed: 300, life: 1.0, size: 3 });
        this.banner(ev.msg || '', '', 2.4, '#ffb080');
        this.addShake(10);
        break;
      case 'kill':
        ev.enemy._deathT = 0;
        if (ev.boss) this.flashWhite = 0.3;
        break;
      case 'lockOn':
        this.lockFx = 1;
        break;
      case 'playerDeath':
        this.flashRed = 1;
        break;
    }
  }

  text(x, y, z, s, color, size) {
    this.texts.push({ x, y, z, s, color, size, t: 0, life: 1.0 });
  }

  addShake(v) {
    if (this.settings.screenShake) this.shake = Math.min(18, Math.max(this.shake, v));
  }

  // ---------------------------------------------------------------- позы
  blendTo(e, key, target, dur, dt, lerpFn) {
    let rs = e._rs;
    if (!rs) rs = e._rs = { cur: target, from: target, key, k: 1, dur: 0.1, gait: 0, lastX: e.x, lastY: e.y, trail: [] };
    if (rs.key !== key) {
      rs.from = rs.cur;
      rs.key = key;
      rs.k = 0;
      rs.dur = Math.max(0.03, dur);
    }
    rs.k += dt;
    rs.cur = lerpFn(rs.from, target, easeOut(clamp(rs.k / rs.dur, 0, 1)));
    return rs.cur;
  }

  heroPose(p, dt) {
    const t = this.time;
    switch (p.state) {
      case 'idle': case 'move': {
        let base = p.blocking ? POSES.block : mergePose(STANCE, { tw: 0.15 + Math.sin(t * 2.2) * 0.03, a: 0.55 + Math.sin(t * 2.2) * 0.04 });
        if (p.parryAge < 0.16) base = POSES.parry;
        return this.blendTo(p, p.parryAge < 0.16 ? 'parry' : p.blocking ? 'block' : 'idle', base, p.parryAge < 0.16 ? 0.04 : 0.12, dt, lerpPose);
      }
      case 'attack': {
        const a = ANIMS[p.atk.anim];
        if (p.phase === 'wind') return this.blendTo(p, 'aw' + p.atk.anim + p.combo, a.wind, p.atk.wind * 0.85, dt, lerpPose);
        if (p.phase === 'act') return this.blendTo(p, 'aa' + p.atk.anim + p.combo, a.strike, p.atk.act * 0.8, dt, lerpPose);
        return this.blendTo(p, 'ar' + p.atk.anim + p.combo, STANCE, p.atk.rec * 1.2, dt, lerpPose);
      }
      case 'roll': return this.blendTo(p, 'roll', POSES.roll, 0.05, dt, lerpPose);
      case 'jump': return this.blendTo(p, 'jump', POSES.jump, 0.08, dt, lerpPose);
      case 'heal': return this.blendTo(p, 'heal', POSES.heal, 0.15, dt, lerpPose);
      case 'hitstun': return this.blendTo(p, 'hurt' + p.lastHitT, POSES.hurt, 0.05, dt, lerpPose);
      case 'guardbreak': return this.blendTo(p, 'gb', POSES.guardbreak, 0.06, dt, lerpPose);
      case 'stagger': return this.blendTo(p, 'stg', POSES.parried, 0.06, dt, lerpPose);
      case 'knockdown':
        if (p.t < 0.75) return this.blendTo(p, 'kd', POSES.down, 0.2, dt, lerpPose);
        return this.blendTo(p, 'kdup', STANCE, 0.35, dt, lerpPose);
      case 'dead':
        return this.blendTo(p, 'dead', POSES.down, 0.6, dt, lerpPose);
    }
    return STANCE;
  }

  enemyPose(e, dt) {
    const beast = e.def.body === 'beast';
    const L = beast ? lerpBeast : lerpPose;
    const BASE = beast ? BEAST_STANCE : STANCE;
    const A = beast ? BEAST_ANIMS : ANIMS;
    const PS = beast ? BEAST_POSES : POSES;
    const t = this.time + e.idx;
    const look = e.def.look || {};
    switch (e.state) {
      case 'idle': case 'move': {
        if (beast) return this.blendTo(e, 'idle', mergePose(BASE, { hd: Math.sin(t * 2) * 0.1, jaw: 0.1 + Math.max(0, Math.sin(t * 1.3)) * 0.2 }), 0.15, dt, L);
        let pose = mergePose(STANCE, { tw: 0.15 + Math.sin(t * 2) * 0.03 });
        if (look.weapon === 'bow') pose = mergePose(pose, { b: -0.2, bext: 0.7, a: 0.7, ext: 0.3 });
        if (look.weapon === 'staff') pose = mergePose(pose, { a: 0.4, ext: 0.5, w: 0.2 });
        if (TWO_HAND.includes(look.weapon) && look.weapon !== 'staff') pose = mergePose(pose, { a: 0.2, ext: 0.55, w: 0.15, tw: -0.1 });
        return this.blendTo(e, 'idle', pose, 0.15, dt, L);
      }
      case 'attack': {
        const st = e.step;
        const a = A[st.anim] || A[beast ? 'bite' : 'slash'];
        const key = e.stepI + st.anim;
        if (e.phase === 'wind') {
          let w = a.wind;
          const wind = st.wind / e.spd;
          // долгий замах подрагивает — видно, что удар задержан
          if (wind > 0.9 && e.phaseT > wind * 0.5) {
            const tr = Math.sin(this.time * 40) * 0.04;
            w = beast ? mergePose(w, { hd: (w.hd || 0) + tr }) : mergePose(w, { w: (w.w ?? STANCE.w) + tr, a: (w.a ?? STANCE.a) + tr });
          }
          return this.blendTo(e, 'w' + key, w, Math.min(0.45, wind * 0.7), dt, L);
        }
        if (e.phase === 'act') return this.blendTo(e, 'a' + key, a.strike, Math.max(0.05, (st.act / e.spd) * 0.6), dt, L);
        const last = e.stepI >= e.move.steps.length - 1;
        return this.blendTo(e, 'r' + key, last ? BASE : a.strike, (st.rec / e.spd) * 1.1, dt, L);
      }
      case 'stagger': return this.blendTo(e, 'stg' + e.lastHitT, PS.stagger, 0.06, dt, L);
      case 'parried': return this.blendTo(e, 'par', PS.parried, 0.06, dt, L);
      case 'broken': case 'dead': return this.blendTo(e, 'brk', PS.broken, 0.25, dt, L);
      case 'evade': return this.blendTo(e, 'ev', beast ? mergePose(BASE, { crouch: 0.3 }) : mergePose(STANCE, { tw: -0.3, crouch: 0.3, lean: -6 }), 0.08, dt, L);
      case 'transition': return this.blendTo(e, 'tr', A.roar ? A.roar.strike : BASE, 0.3, dt, L);
    }
    return BASE;
  }

  // ---------------------------------------------------------------- камера
  updateCamera(dt) {
    const w = this.world, p = w.player, V = this.viewW;
    const lock = p.lock && p.lock.state !== 'dead' ? p.lock : null;
    let tx = p.x, ty = p.y;
    let zoom = 1.5;
    // смотрим чуть вперёд по ходу
    tx += (p.vx || 0) * 0.25; ty += (p.vy || 0) * 0.25;
    if (lock) {
      tx = lerp(p.x, lock.x, 0.4);
      ty = lerp(p.y, lock.y, 0.4);
      const dx = Math.abs(lock.x - p.x) + 320, dy = Math.abs(lock.y - p.y) + 300;
      zoom = clamp(Math.min(V / dx, VIEW_H / dy), 0.75, 1.5);
    }
    // на телефоне — крупнее, и действие чуть левее, подальше от кнопок
    if (this.touchHud) {
      zoom *= 1.2;
      tx += this.viewW * 0.07 / zoom;
    }
    const k = 1 - Math.pow(0.03, dt);
    this.cam.x = lerp(this.cam.x, tx, k);
    this.cam.y = lerp(this.cam.y, ty, k);
    this.cam.z = lerp(this.cam.z, zoom, 1 - Math.pow(0.2, dt));
  }

  toScreen(x, y) {
    const c = this.cam;
    return [(x - c.x) * c.z + this.viewW / 2, (y - c.y) * c.z + VIEW_H / 2];
  }

  // ---------------------------------------------------------------- кадр
  draw(dt) {
    const w = this.world;
    if (!w) return;
    this.time += dt;
    const ctx = this.ctx;
    const V = this.viewW;
    const p = w.player;
    this.updateCamera(dt);
    const sx = (Math.random() - 0.5) * this.shake, sy = (Math.random() - 0.5) * this.shake;
    this.shake = Math.max(0, this.shake - dt * 40);

    ctx.setTransform(this.pxScale, 0, 0, this.pxScale, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.fillStyle = shade(this.theme.ground, -0.55);
    ctx.fillRect(0, 0, V, VIEW_H);

    ctx.save();
    ctx.translate(V / 2 + sx, VIEW_H / 2 + sy);
    ctx.scale(this.cam.z, this.cam.z);
    ctx.translate(-this.cam.x, -this.cam.y);
    const sc = this.scene;
    ctx.drawImage(sc.floor, 0, 0);
    this.drawLights(false);

    // на земле: метки зон, волны, зона опасного удара
    for (const hz of w.hazards) this.drawHazard(hz, true);
    for (const pr of w.projectiles) if (pr.ring) this.drawRing(pr);
    for (const e of w.enemies) this.drawPerilZone(e);
    this.drawHints(p, true);
    // тени
    for (const e of [p, ...w.enemies]) {
      if (e.state === 'dead' && (e._deathT || 0) > 1.5) continue;
      const h = e.z || 0;
      const r = (e.def && e.def.body === 'beast' ? e.r * 1.3 : e.r * 1.1) * (1 - Math.min(0.5, h / 400));
      ctx.fillStyle = `rgba(0,0,0,${0.35 * (1 - Math.min(0.6, h / 300))})`;
      ctx.beginPath(); ctx.ellipse(e.x + 3, e.y + 5, r, r * 0.85, 0, 0, TAU); ctx.fill();
    }
    // бойцы — по глубине
    const list = [p, ...w.enemies].sort((a, b) => a.y - b.y);
    for (const e of list) {
      if (e === p) this.drawHero(p, dt);
      else this.drawEnemy(e, dt);
    }
    // снаряды
    for (const pr of w.projectiles) if (!pr.ring) this.drawProjectile(pr);
    // столбы
    for (const hz of w.hazards) this.drawHazard(hz, false);
    // верхний слой: кроны
    ctx.drawImage(sc.top, 0, 0);
    this.drawLights(true);
    this.updateParticles(dt);
    this.drawLock(p, dt);
    this.drawPerilMarks();
    this.drawHints(p, false);
    ctx.restore();

    this.drawAmbient(dt);
    // виньетка и вспышки
    const vg = ctx.createRadialGradient(V / 2, VIEW_H / 2, VIEW_H * 0.4, V / 2, VIEW_H / 2, V * 0.7);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, V, VIEW_H);
    ctx.fillStyle = this.theme.fog;
    ctx.fillRect(0, 0, V, VIEW_H);
    this.drawOffscreen();
    if (w.slowT > 0) {
      ctx.fillStyle = 'rgba(90,150,255,0.12)';
      ctx.fillRect(0, 0, V, VIEW_H);
    }
    if (this.flashRed > 0) {
      const g = ctx.createRadialGradient(V / 2, VIEW_H / 2, VIEW_H * 0.2, V / 2, VIEW_H / 2, V * 0.7);
      g.addColorStop(0, 'rgba(160,0,0,0)');
      g.addColorStop(1, `rgba(160,0,0,${0.5 * this.flashRed})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, V, VIEW_H);
      this.flashRed = Math.max(0, this.flashRed - dt * 2);
    }
    if (this.flashWhite > 0) {
      ctx.fillStyle = `rgba(255,250,235,${this.flashWhite})`;
      ctx.fillRect(0, 0, V, VIEW_H);
      this.flashWhite = Math.max(0, this.flashWhite - dt * 2.5);
    }
    this.drawHUD(dt);
    for (const e of [p, ...w.enemies]) if (e._rs) { e._rs.lastX = e.x; e._rs.lastY = e.y; }
  }

  drawLights(flames) {
    const ctx = this.ctx;
    for (const l of this.scene.lights) {
      if (!flames) {
        const fl = l.fire ? 0.85 + Math.sin(this.time * 13 + l.x) * 0.08 + Math.random() * 0.07 : 0.9 + Math.sin(this.time * 1.5 + l.x) * 0.1;
        const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r * fl);
        g.addColorStop(0, l.c + (l.fire ? '50' : '30'));
        g.addColorStop(1, l.c + '00');
        ctx.fillStyle = g;
        ctx.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
        continue;
      }
      if (l.fire) {
        const fl = 0.8 + Math.sin(this.time * 13 + l.x) * 0.1 + Math.random() * 0.1;
        ctx.fillStyle = '#ff8a30';
        ctx.beginPath(); ctx.arc(l.x, l.y - 2, 10 * fl, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffd070';
        ctx.beginPath(); ctx.arc(l.x, l.y - 4, 5 * fl, 0, TAU); ctx.fill();
        if (Math.random() < 0.15) this.particles.push({ kind: 'ember', x: l.x + (Math.random() - 0.5) * 10, y: l.y, z: 10, vx: (Math.random() - 0.5) * 20, vy: (Math.random() - 0.5) * 20, vz: 60, g: 0, life: 0.9, max: 0.9, size: 2, color: '#ffa040' });
      } else if (l.wisp) {
        const x = l.x + Math.sin(this.time * 0.7 + l.y) * 20, y = l.y + Math.cos(this.time * 0.9 + l.x) * 14;
        ctx.fillStyle = l.c;
        ctx.shadowColor = l.c; ctx.shadowBlur = 14;
        ctx.beginPath(); ctx.arc(x, y, 3.5, 0, TAU); ctx.fill();
        ctx.shadowBlur = 0;
      }
    }
  }

  // локальная точка фигуры → мир
  local(e, ang, lx, ly, k = 1) {
    const c = Math.cos(ang), s = Math.sin(ang);
    return [e.x + (c * lx - s * ly) * k, e.y - (e.z || 0) * ZK + (s * lx + c * ly) * k];
  }

  drawHero(p, dt) {
    const ctx = this.ctx;
    const pose = this.heroPose(p, dt);
    const rs = p._rs;
    const moved = rs ? Math.hypot(p.x - rs.lastX, p.y - rs.lastY) : 0;
    if (rs) rs.gait += moved * 0.07;
    let ang = p.ang;
    if (p.state === 'roll') ang = p.rollDir;
    const lift = 1 + (p.z || 0) / 500;
    ctx.save();
    ctx.translate(p.x, p.y - p.z * ZK);
    ctx.rotate(ang);
    ctx.scale(lift, lift);
    if (p.state === 'roll' && p.t < PL.roll.iframes) ctx.globalAlpha = 0.75;
    if (p._flash > 0) { ctx.filter = 'brightness(2.2)'; p._flash -= dt; }
    if (p.counterT > 0) { ctx.shadowColor = '#80c8ff'; ctx.shadowBlur = 16; }
    const c = Math.cos(ang), s = Math.sin(ang);
    const lv = { vx: ((p.vx || 0) * c + (p.vy || 0) * s) / PL.speed, vy: (-(p.vx || 0) * s + (p.vy || 0) * c) / PL.speed };
    const r = drawHuman(ctx, pose, HERO_LOOK, { s: 1, t: this.time, vx: lv.vx, vy: lv.vy, walk: rs ? rs.gait : 0, moving: moved > 0.3 && p.free() });
    ctx.restore();
    if (p.state === 'heal' && r) {
      const [hx, hy] = this.local(p, ang, r.handL[0], r.handL[1], lift);
      ctx.fillStyle = '#ffcf60';
      ctx.shadowColor = '#ffcf60'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(hx, hy, 4.5, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
    }
    this.trail(p, ang, r, lift, p.state === 'attack' && (p.phase === 'act' || (p.phase === 'rec' && p.phaseT < 0.05)), p.atk && p.atk.heavy ? '#ffe0a0' : '#ffffff');
  }

  drawEnemy(e, dt) {
    const ctx = this.ctx;
    const d = e.def, look = d.look || {};
    if (e.state === 'dead') {
      e._deathT = (e._deathT || 0) + dt;
      if (e._deathT > 1.6) return;
      // распадается пеплом
      if (Math.random() < 0.8) {
        this.particles.push({ kind: 'ash', x: e.x + (Math.random() - 0.5) * e.r * 2, y: e.y + (Math.random() - 0.5) * e.r * 2, z: Math.random() * 30, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30, vz: 40 + Math.random() * 60, g: 0, life: 1.2, max: 1.2, size: 2 + Math.random() * 2, color: Math.random() < 0.3 ? '#ff9040' : '#5a5050' });
      }
    }
    const pose = this.enemyPose(e, dt);
    const rs = e._rs;
    const moved = rs ? Math.hypot(e.x - rs.lastX, e.y - rs.lastY) : 0;
    if (rs) rs.gait += moved * 0.07 / d.scale;
    const hover = d.hover ? 10 + Math.sin(this.time * 2 + e.idx) * 5 : 0;
    const z = (e.z || 0) + hover;
    const lift = 1 + z / 500;
    ctx.save();
    ctx.translate(e.x, e.y - z * ZK);
    let alpha = look.alpha ?? 1;
    if (e.state === 'dead') alpha *= clamp(1 - e._deathT / 1.6, 0, 1);
    if (e.blinkT > 0) alpha *= clamp(1 - e.blinkT / 0.25, 0, 1);
    ctx.globalAlpha = alpha;
    // аура фазы
    const aura = e.aura || (look.glow && d.ghost ? look.glow : null);
    if (aura && e.state !== 'dead') {
      const R = e.r * 2.6;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
      g.addColorStop(0, aura + '55');
      g.addColorStop(1, aura + '00');
      ctx.fillStyle = g;
      ctx.fillRect(-R, -R, R * 2, R * 2);
      if (Math.random() < 0.3) this.particles.push({ kind: 'ember', x: e.x + (Math.random() - 0.5) * e.r * 2, y: e.y + (Math.random() - 0.5) * e.r * 2, z: 20, vx: 0, vy: 0, vz: 50, g: 0, life: 0.8, max: 0.8, size: 2, color: aura });
    }
    if (look.embers && Math.random() < 0.2) this.particles.push({ kind: 'ember', x: e.x + (Math.random() - 0.5) * e.r * 2, y: e.y + (Math.random() - 0.5) * e.r * 2, z: 30, vx: 0, vy: 0, vz: 40, g: 0, life: 0.9, max: 0.9, size: 2, color: '#ff9040' });
    ctx.rotate(e.ang);
    ctx.scale(lift, lift);
    if (look.shadow) { ctx.shadowColor = '#000'; ctx.shadowBlur = 18; }
    else if (look.glow) { ctx.shadowColor = look.glow; ctx.shadowBlur = 12; }
    if (e._flash > 0) { ctx.filter = 'brightness(2.5)'; e._flash -= dt; }
    if (e.state === 'broken') { ctx.shadowColor = '#ffd060'; ctx.shadowBlur = 20; }
    let r;
    if (d.body === 'beast') {
      r = drawBeast(ctx, pose, look, { R: e.r, t: this.time + e.idx, gait: rs ? rs.gait : 0, moving: moved > 0.3 });
    } else {
      const lookE = Object.assign({ bulk: d.bulk }, look);
      const twoHand = TWO_HAND.includes(look.weapon) && !(e.state === 'attack' && ['cast', 'bash', 'throw'].includes(e.step.anim));
      r = drawHuman(ctx, pose, lookE, { s: d.scale, t: this.time + e.idx, walk: rs ? rs.gait : 0, moving: moved > 0.3, nocked: e.state === 'attack' && e.phase === 'wind', twoHand });
    }
    ctx.restore();
    if (r && e.state !== 'dead') {
      const active = e.state === 'attack' && e.step && e.step.dmg && !e.step.proj && !e.step.area && (e.phase === 'act' || (e.phase === 'rec' && e.phaseT < 0.04));
      this.trail(e, e.ang, r, lift, active, e.step && e.step.perilous ? '#ff5040' : '#ffe8d0', z);
    }
  }

  // Красный сектор на земле: куда придётся опасный удар
  drawPerilZone(e) {
    if (!this.settings.perilHints || e.state !== 'attack' || e.phase !== 'wind' || !e.step.perilous || !e.step.dmg || e.step.proj || e.step.area) return;
    const st = e.step, ctx = this.ctx;
    const k = clamp(e.phaseT / (st.wind / e.spd), 0, 1);
    const R = e.r + st.reach + (st.lunge || 0) * 0.6;
    const arc = stepArc(st);
    ctx.save();
    ctx.fillStyle = `rgba(200,30,20,${0.08 + k * 0.16})`;
    ctx.strokeStyle = `rgba(255,60,40,${0.25 + k * 0.4})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (st.leap) {
      const t = e.leapTo || this.world.player;
      ctx.arc(t.x, t.y, e.r + st.reach, 0, TAU);
    } else if (arc >= Math.PI - 0.01) ctx.arc(e.x, e.y, R, 0, TAU);
    else {
      ctx.moveTo(e.x, e.y);
      ctx.arc(e.x, e.y, R, e.ang - arc, e.ang + arc);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  drawPerilMarks() {
    if (!this.settings.perilHints) return;
    const ctx = this.ctx;
    for (const e of this.world.enemies) {
      if (!(e.state === 'attack' && e.step.perilous && e.phase === 'wind')) continue;
      const k = clamp(e.phaseT / 0.15, 0, 1);
      const x = e.x, y = e.y - (e.z || 0) * ZK - e.r - 34;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(k + 0.2, k + 0.2);
      ctx.fillStyle = '#c01818';
      ctx.shadowColor = '#ff2020'; ctx.shadowBlur = 16;
      ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(13, 0); ctx.lineTo(0, 16); ctx.lineTo(-13, 0); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 1);
      ctx.restore();
    }
  }

  drawLock(p, dt) {
    const e = p.lock;
    this.lockFx = Math.max(0, (this.lockFx || 0) - dt * 3);
    if (!e || e.state === 'dead') return;
    const ctx = this.ctx;
    const R = (e.def.body === 'beast' ? e.r * 1.4 : e.r) + 16 + this.lockFx * 30;
    const y = e.y - (e.z || 0) * ZK;
    ctx.save();
    ctx.translate(e.x, y);
    ctx.rotate(this.time * 0.8);
    ctx.strokeStyle = 'rgba(255,240,210,0.85)';
    ctx.shadowColor = '#ffd080'; ctx.shadowBlur = 8;
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      ctx.beginPath(); ctx.arc(0, 0, R, a - 0.35, a + 0.35); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (R + 6), Math.sin(a) * (R + 6));
      ctx.lineTo(Math.cos(a) * (R - 2), Math.sin(a) * (R - 2));
      ctx.stroke();
    }
    ctx.restore();
  }

  // Стрелки у края экрана: где противники, которых не видно
  drawOffscreen() {
    const ctx = this.ctx, V = this.viewW, m = 34;
    for (const e of this.world.enemies) {
      if (e.state === 'dead') continue;
      const [x, y] = this.toScreen(e.x, e.y);
      if (x > -10 && x < V + 10 && y > -10 && y < VIEW_H + 10) continue;
      const cx = V / 2, cy = VIEW_H / 2;
      const a = Math.atan2(y - cy, x - cx);
      const k = Math.min((V / 2 - m) / Math.abs(Math.cos(a) || 1e-6), (VIEW_H / 2 - m) / Math.abs(Math.sin(a) || 1e-6));
      const px = cx + Math.cos(a) * k, py = cy + Math.sin(a) * k;
      const attacking = e.state === 'attack' && e.phase === 'wind';
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(a);
      ctx.fillStyle = attacking ? (e.step.perilous ? '#ff3020' : '#ffd060') : 'rgba(232,220,200,0.8)';
      ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -10); ctx.lineTo(-4, 0); ctx.lineTo(-8, 10); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  // След оружия: храним точки рукояти и острия в мировых координатах
  trail(ent, ang, r, k, active, color, z) {
    const rs = ent._rs;
    if (!rs || !r || !r.tip) return;
    const now = this.time;
    if (active) {
      const zz = z ?? ent.z ?? 0;
      const e = { x: ent.x, y: ent.y, z: zz };
      const [hx, hy] = this.local(e, ang, r.hand[0], r.hand[1], k);
      const [tx, ty] = this.local(e, ang, r.tip[0], r.tip[1], k);
      rs.trail.push({ hx, hy, tx, ty, t: now });
    }
    rs.trail = rs.trail.filter((q) => now - q.t < 0.13);
    const tr = rs.trail;
    if (tr.length < 2) return;
    const ctx = this.ctx;
    ctx.save();
    for (let i = 1; i < tr.length; i++) {
      const a = tr[i - 1], b = tr[i];
      const al = clamp(1 - (now - b.t) / 0.13, 0, 1) * 0.5;
      ctx.fillStyle = color;
      ctx.globalAlpha = al;
      ctx.beginPath();
      ctx.moveTo(lerp(a.hx, a.tx, 0.35), lerp(a.hy, a.ty, 0.35));
      ctx.lineTo(a.tx, a.ty);
      ctx.lineTo(b.tx, b.ty);
      ctx.lineTo(lerp(b.hx, b.tx, 0.35), lerp(b.hy, b.ty, 0.35));
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  drawRing(pr) {
    const ctx = this.ctx;
    const k = clamp(pr.life / 1.2, 0, 1);
    const a0 = pr.half >= Math.PI ? 0 : pr.ang - pr.half, a1 = pr.half >= Math.PI ? TAU : pr.ang + pr.half;
    ctx.save();
    ctx.globalAlpha = Math.min(1, k + 0.2);
    if (pr.kind === 'shock') {
      ctx.strokeStyle = shade(this.theme.groundTop, 0.25);
      ctx.lineWidth = pr.thick * 1.2;
      ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.rad, a0, a1); ctx.stroke();
      ctx.strokeStyle = shade(this.theme.groundTop, -0.3);
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.rad + pr.thick * 0.6, a0, a1); ctx.stroke();
      if (Math.random() < 0.6) {
        const a = a0 + Math.random() * (a1 - a0);
        this.particles.push({ kind: 'dust', x: pr.x + Math.cos(a) * pr.rad, y: pr.y + Math.sin(a) * pr.rad, z: 2, vx: 0, vy: 0, vz: 20, g: 0, life: 0.5, max: 0.5, size: 8, color: shade(this.theme.groundTop, 0.2) });
      }
    } else {
      ctx.strokeStyle = '#ff9030';
      ctx.shadowColor = '#ff6020'; ctx.shadowBlur = 18;
      ctx.lineWidth = pr.thick * 1.3;
      ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.rad, a0, a1); ctx.stroke();
      ctx.strokeStyle = '#ffe070';
      ctx.lineWidth = pr.thick * 0.45;
      ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.rad, a0, a1); ctx.stroke();
      for (let i = 0; i < 2; i++) {
        const a = a0 + Math.random() * (a1 - a0);
        this.particles.push({ kind: 'ember', x: pr.x + Math.cos(a) * pr.rad, y: pr.y + Math.sin(a) * pr.rad, z: 5, vx: 0, vy: 0, vz: 80, g: 0, life: 0.5, max: 0.5, size: 2, color: '#ffa040' });
      }
    }
    ctx.restore();
  }

  drawProjectile(pr) {
    const ctx = this.ctx;
    const x = pr.x, y = pr.y - pr.z * ZK;
    const ang = Math.atan2(pr.vy - pr.vz * ZK * 0, pr.vx);
    const reflected = pr.owner === 'player';
    // тень снаряда
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(pr.x, pr.y + 3, pr.r * 0.9, pr.r * 0.6, 0, 0, TAU); ctx.fill();
    ctx.save();
    ctx.translate(x, y);
    const col = reflected ? '#ffe080' : projColor(pr.kind);
    switch (pr.kind) {
      case 'arrow':
        ctx.rotate(ang);
        ctx.strokeStyle = '#c8b090'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(10, 0); ctx.stroke();
        ctx.fillStyle = reflected ? col : '#d0d4dc';
        ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(8, -4); ctx.lineTo(8, 4); ctx.fill();
        ctx.fillStyle = '#e0e0e0';
        ctx.fillRect(-24, -3, 6, 6);
        break;
      case 'knife':
        ctx.rotate(this.time * 25);
        ctx.fillStyle = reflected ? col : '#d0d4dc';
        ctx.fillRect(-9, -2, 18, 4);
        break;
      case 'flask':
        ctx.rotate(this.time * 12);
        ctx.fillStyle = '#80c040';
        ctx.beginPath(); ctx.arc(0, 2, 7, 0, TAU); ctx.fill();
        ctx.fillStyle = '#6a5a40'; ctx.fillRect(-2, -10, 4, 6);
        break;
      case 'wave': {
        ctx.rotate(ang);
        ctx.strokeStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 14;
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(-10, 0, 26, -1.2, 1.2); ctx.stroke();
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(-20, 0, 26, -1.0, 1.0); ctx.stroke();
        break;
      }
      default: {
        // шары: огонь, магия, пустота
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, pr.r * 2.2);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.3, col);
        g.addColorStop(1, col + '00');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, pr.r * 2.2, 0, TAU); ctx.fill();
        if (Math.random() < 0.6) this.particles.push({ kind: 'ember', x: pr.x, y: pr.y, z: pr.z, vx: -pr.vx * 0.1, vy: -pr.vy * 0.1, vz: 20, g: 0, life: 0.4, max: 0.4, size: 3, color: col });
      }
    }
    ctx.restore();
  }

  drawHazard(hz, markOnly) {
    const ctx = this.ctx;
    const col = hazardColor(hz.kind);
    const R = hz.w / 2;
    if (markOnly) {
      if (hz.fired) {
        // выжженный след
        const at = hz.t - hz.delay, life = hz.active + (hz.linger || 0.4);
        ctx.fillStyle = `rgba(0,0,0,${0.3 * clamp(1 - at / life, 0, 1)})`;
        ctx.beginPath(); ctx.arc(hz.x, hz.y, R * 0.9, 0, TAU); ctx.fill();
        return;
      }
      const k = clamp(hz.t / hz.delay, 0, 1);
      const pulse = 0.5 + Math.sin(this.time * 18) * 0.25;
      ctx.fillStyle = col + '30';
      ctx.beginPath(); ctx.arc(hz.x, hz.y, R, 0, TAU); ctx.fill();
      ctx.strokeStyle = col + 'aa'; ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = col + Math.round(pulse * 150).toString(16).padStart(2, '0');
      ctx.beginPath(); ctx.arc(hz.x, hz.y, R * k, 0, TAU); ctx.fill();
      return;
    }
    if (!hz.fired) return;
    const at = hz.t - hz.delay;
    const life = hz.active + (hz.linger || 0.4);
    const k = clamp(1 - at / life, 0, 1);
    ctx.save();
    if (hz.kind === 'lightning') {
      ctx.strokeStyle = '#ffffff';
      ctx.shadowColor = col; ctx.shadowBlur = 20;
      ctx.lineWidth = 4 * k + 1;
      ctx.globalAlpha = k;
      ctx.beginPath();
      let x = hz.x, y = hz.y - 600;
      ctx.moveTo(x, y);
      for (; y < hz.y; y += 40) {
        x = hz.x + (Math.random() - 0.5) * 34;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(hz.x, hz.y);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.globalAlpha = k * 0.5;
      ctx.beginPath(); ctx.arc(hz.x, hz.y, R * (1.2 - k * 0.3), 0, TAU); ctx.fill();
    } else if (hz.kind === 'poison') {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + this.time * 0.3;
        ctx.fillStyle = `rgba(120,180,60,${0.28 * k})`;
        ctx.beginPath();
        ctx.arc(hz.x + Math.cos(a) * R * 0.45, hz.y + Math.sin(a) * R * 0.45 - at * 12, R * 0.55, 0, TAU);
        ctx.fill();
      }
    } else {
      // столб огня или пустоты сверху: яркое ядро и языки
      const g = ctx.createRadialGradient(hz.x, hz.y, 0, hz.x, hz.y, R * 1.15);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, col + 'ee');
      g.addColorStop(1, col + '00');
      ctx.globalAlpha = k;
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(hz.x, hz.y, R * 1.15 * (0.7 + 0.3 * k), 0, TAU); ctx.fill();
      ctx.fillStyle = hz.kind === 'void' ? '#d0b0ff' : '#ffd060';
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + this.time * 4;
        const len = R * (0.6 + Math.random() * 0.6);
        ctx.beginPath();
        ctx.moveTo(hz.x + Math.cos(a - 0.25) * R * 0.3, hz.y + Math.sin(a - 0.25) * R * 0.3);
        ctx.lineTo(hz.x + Math.cos(a) * len, hz.y + Math.sin(a) * len - len * 0.5);
        ctx.lineTo(hz.x + Math.cos(a + 0.25) * R * 0.3, hz.y + Math.sin(a + 0.25) * R * 0.3);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawHints(p, ground) {
    const w = this.world, s = this.settings, ctx = this.ctx;
    const th = w.threat;
    if (!th || p.state === 'dead') return;
    const showParry = s.parryHints && th.parryable && th.t <= w.settings.parryWindow;
    const showDodge = s.dodgeHints && th.t <= w.settings.dodgeWindow;
    const cx = p.x, cy = p.y - p.z * ZK;
    if (ground) return;
    if (showParry) {
      ctx.strokeStyle = '#ffd040';
      ctx.shadowColor = '#ffd040'; ctx.shadowBlur = 14;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(cx, cy, 46, 0, TAU); ctx.stroke();
      ctx.shadowBlur = 0;
      this.label(cx + 40, cy - 46, this.hintLabels ? this.hintLabels.parry : 'LB', '#ffd040');
    }
    if (showDodge) {
      ctx.strokeStyle = '#60c0ff';
      ctx.shadowColor = '#60c0ff'; ctx.shadowBlur = 14;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.beginPath(); ctx.arc(cx, cy, 58, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.shadowBlur = 0;
      this.label(cx - 40, cy - 46, this.hintLabels ? this.hintLabels.dodge : 'B', '#60c0ff');
    }
  }

  label(x, y, text, color) {
    const ctx = this.ctx;
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    const hw = Math.max(15, ctx.measureText(text).width / 2 + 8);
    ctx.beginPath(); ctx.arc(x - hw + 15, y, 15, Math.PI / 2, Math.PI * 1.5); ctx.arc(x + hw - 15, y, 15, -Math.PI / 2, Math.PI / 2); ctx.fill();
    ctx.fillStyle = color;
    ctx.fillText(text, x, y + 1);
    ctx.textBaseline = 'alphabetic';
  }

  updateParticles(dt) {
    const ctx = this.ctx;
    for (const q of this.particles) {
      q.life -= dt;
      q.vz = (q.vz || 0) - (q.g || 0) * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z = (q.z || 0) + q.vz * dt;
      if (q.z < 0) {
        q.z = 0;
        if (q.kind === 'blood') { q.vx = 0; q.vy = 0; q.vz = 0; q.life = Math.max(q.life, 0.3); }
        else q.vz = 0;
      }
      if (q.kind === 'dust' || q.kind === 'smoke') { const f = Math.pow(0.1, dt); q.vx *= f; q.vy *= f; q.vz *= f; }
      const k = clamp(q.life / q.max, 0, 1);
      const x = q.x, y = q.y - q.z * ZK;
      switch (q.kind) {
        case 'spark':
          ctx.strokeStyle = q.color;
          ctx.globalAlpha = k;
          ctx.lineWidth = q.size;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - q.vx * 0.03, y - (q.vy - q.vz * ZK) * 0.03); ctx.stroke();
          break;
        case 'ring':
          ctx.strokeStyle = q.color;
          ctx.globalAlpha = k;
          ctx.lineWidth = q.w * k + 0.5;
          ctx.beginPath(); ctx.arc(x, y, lerp(q.r1, q.r0, k), 0, TAU); ctx.stroke();
          break;
        case 'dust':
        case 'smoke':
          ctx.fillStyle = q.color;
          ctx.globalAlpha = k * 0.4;
          ctx.beginPath(); ctx.arc(x, y, q.size * (1.6 - k), 0, TAU); ctx.fill();
          break;
        case 'ember':
        case 'mote':
          ctx.fillStyle = q.color;
          ctx.globalAlpha = k;
          ctx.shadowColor = q.color; ctx.shadowBlur = 6;
          ctx.fillRect(x - q.size / 2, y - q.size / 2, q.size, q.size);
          ctx.shadowBlur = 0;
          break;
        default:
          ctx.fillStyle = q.color;
          ctx.globalAlpha = k;
          ctx.fillRect(x - q.size / 2, y - q.size / 2, q.size, q.size);
      }
    }
    ctx.globalAlpha = 1;
    this.particles = this.particles.filter((q) => q.life > 0);
    if (this.particles.length > 900) this.particles.splice(0, this.particles.length - 900);
    // всплывающие числа
    for (const tx of this.texts) {
      tx.t += dt;
      const k = tx.t / tx.life;
      ctx.globalAlpha = clamp(1.4 - k * 1.4, 0, 1);
      ctx.font = `bold ${tx.size}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      const y = tx.y - tx.z * ZK - easeOut(Math.min(1, k * 2)) * 30;
      ctx.strokeText(tx.s, tx.x, y);
      ctx.fillStyle = tx.color;
      ctx.fillText(tx.s, tx.x, y);
    }
    ctx.globalAlpha = 1;
    this.texts = this.texts.filter((t) => t.t < t.life);
  }

  drawAmbient(dt) {
    const ctx = this.ctx, V = this.viewW, kind = this.theme.particles;
    const n = 60;
    while (this.ambient.length < n) {
      this.ambient.push({ x: Math.random() * V, y: Math.random() * VIEW_H, s: 1 + Math.random() * 2.5, v: 0.5 + Math.random(), ph: Math.random() * TAU });
    }
    const t = this.time;
    for (const a of this.ambient) {
      let vx = 0, vy = 0, color = '#999', alpha = 0.5;
      switch (kind) {
        case 'embers': vx = Math.sin(t + a.ph) * 15; vy = -30 * a.v; color = '#ff9040'; alpha = 0.7; break;
        case 'snow': vx = -30 + Math.sin(t + a.ph) * 20; vy = 30 * a.v; color = '#ffffff'; alpha = 0.7; break;
        case 'leaves': vx = -30 * a.v; vy = 25 * a.v + Math.sin(t * 2 + a.ph) * 20; color = '#8a9a40'; alpha = 0.7; break;
        case 'motes': vx = Math.sin(t * 0.7 + a.ph) * 12; vy = Math.cos(t * 0.5 + a.ph) * 10; color = this.theme.light; alpha = 0.5 + Math.sin(t * 3 + a.ph) * 0.3; break;
        case 'void': vx = Math.sin(t * 0.4 + a.ph) * 8; vy = -12 * a.v; color = '#b090ff'; alpha = 0.6; break;
        default: vx = -10 + Math.sin(t + a.ph) * 10; vy = 18 * a.v; color = '#b0a8a0'; alpha = 0.45;
      }
      a.x += vx * dt; a.y += vy * dt;
      if (a.y > VIEW_H) a.y -= VIEW_H;
      if (a.y < 0) a.y += VIEW_H;
      if (a.x < 0) a.x += V;
      if (a.x > V) a.x -= V;
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.fillStyle = color;
      ctx.fillRect(a.x, a.y, a.s, a.s);
    }
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- интерфейс
  drawHUD(dt) {
    const ctx = this.ctx, w = this.world, p = w.player, V = this.viewW;
    if (this.hudOff) return;
    // здоровье
    const bar = (x, y, wd, h, k, ghostK, color, ghostColor, back = 'rgba(0,0,0,0.55)') => {
      ctx.fillStyle = back;
      ctx.fillRect(x - 2, y - 2, wd + 4, h + 4);
      if (ghostK > k) {
        ctx.fillStyle = ghostColor;
        ctx.fillRect(x, y, wd * clamp(ghostK, 0, 1), h);
      }
      ctx.fillStyle = color;
      ctx.fillRect(x, y, wd * clamp(k, 0, 1), h);
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(x, y, wd * clamp(k, 0, 1), h * 0.35);
    };
    const ghost = (key, val) => {
      let g = this.hpGhost.get(key);
      if (g === undefined || g < val) g = val;
      g = Math.max(val, g - dt * 0.35);
      this.hpGhost.set(key, g);
      return g;
    };
    const hpK = p.hp / p.maxHp;
    bar(24, 22, 280, 14, hpK, ghost('p', hpK), '#b02a24', '#e0c060');
    const stK = Math.max(0, p.st) / p.maxSt;
    bar(24, 44, 220, 8, stK, 0, p.st < 20 ? '#a0a040' : '#4a9a50', '#000');
    // фляги
    for (let i = 0; i < p.maxFlasks; i++) {
      const x = 30 + i * 20, y = 70;
      const full = i < p.flasks;
      ctx.fillStyle = full ? '#e0a030' : 'rgba(255,255,255,0.15)';
      if (full) { ctx.shadowColor = '#ffb040'; ctx.shadowBlur = 8; }
      ctx.beginPath(); ctx.arc(x, y + 8, 7, 0, TAU); ctx.fill();
      ctx.fillRect(x - 2.5, y - 4, 5, 7);
      ctx.shadowBlur = 0;
    }
    // противники — полосы внизу
    const list = w.enemies;
    const narrow = this.touchHud && V < 1150;
    const bw = this.touchHud ? (narrow ? Math.min(620, V - 60) : Math.min(560, V - 720)) : Math.min(620, V - 160);
    list.forEach((e, i) => {
      // с кнопками на экране полосы противников — сверху, чтобы пальцы их не закрывали
      const y = this.touchHud ? (narrow ? 118 : 40) + i * 46 : VIEW_H - 46 - (list.length - 1 - i) * 46;
      const x = (V - bw) / 2;
      const alpha = e.state === 'dead' ? 0.35 : 1;
      ctx.globalAlpha = alpha;
      ctx.font = '16px Georgia, serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#e8dcc8';
      ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      ctx.lineWidth = 3;
      ctx.strokeText(e.def.name, x, y - 8);
      ctx.fillText(e.def.name, x, y - 8);
      const k = e.hp / e.maxHp;
      bar(x, y, bw, 10, k, ghost(e, k), e.aura ? shade('#b02a24', 0.1) : '#9a2a22', '#e0c060');
      // равновесие — растёт от центра
      const pk = clamp(e.post / e.maxPost, 0, 1);
      if (pk > 0.01) {
        const pw = bw * 0.6 * pk;
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(V / 2 - bw * 0.3 - 1, y + 14, bw * 0.6 + 2, 6);
        ctx.fillStyle = e.state === 'broken' ? '#ffffff' : pk > 0.75 ? '#ffb030' : '#d8a040';
        ctx.fillRect(V / 2 - pw / 2, y + 15, pw, 4);
      }
      ctx.globalAlpha = 1;
    });
    // баннеры
    for (const b of this.banners) {
      b.t += dt;
      const k = b.t / b.dur;
      const a = clamp(Math.min(b.t / 0.4, (b.dur - b.t) / 0.6), 0, 1);
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.font = '34px Georgia, serif';
      const y = VIEW_H * 0.3;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(0, y - 40, V, b.sub ? 82 : 60);
      ctx.fillStyle = b.color;
      ctx.fillText(b.text, V / 2, y);
      if (b.sub) {
        ctx.font = 'italic 17px Georgia, serif';
        ctx.fillStyle = '#b8aa98';
        ctx.fillText(b.sub, V / 2, y + 28);
      }
      void k;
    }
    ctx.globalAlpha = 1;
    this.banners = this.banners.filter((b) => b.t < b.dur);
    // итог
    if (p.state === 'dead') this.bigText('ТЫ ПАЛ', '#a02020', clamp(p.t / 1.2, 0, 1));
    else if (w.living().length === 0 && w.enemies.length) {
      const t = Math.max(...w.enemies.map((e) => e._deathT || 0));
      this.bigText('ПЕПЕЛ ОСЕЛ', '#e0c070', clamp((t - 0.6) / 1.0, 0, 1));
    }
  }

  bigText(s, color, a) {
    if (a <= 0) return;
    const ctx = this.ctx, V = this.viewW;
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, VIEW_H / 2 - 50, V, 90);
    ctx.font = '56px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(s, V / 2, VIEW_H / 2 - 4);
    ctx.textBaseline = 'alphabetic';
    ctx.globalAlpha = 1;
  }
}

function hazardColor(kind) {
  return { fire: '#ff7020', lightning: '#a0d8ff', void: '#a070ff', poison: '#90c040' }[kind] || '#ff7020';
}

function projColor(kind) {
  return { fire: '#ff8030', orb: '#80d0ff', void: '#a070ff', wave: '#c0e8ff', flamewave: '#ff9030', shock: '#a09080', arrow: '#c8b090', knife: '#d0d4dc', flask: '#80c040' }[kind] || '#ffffff';
}
