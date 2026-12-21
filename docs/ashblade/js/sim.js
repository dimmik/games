// Симуляция боя, вид сверху: герой, противники, снаряды, зоны. Без DOM — её же гоняют тесты.
// Координаты: x вправо, y вниз (как на экране), z — высота над землёй. Угол 0 — вправо, по часовой.
import { makeRng, clamp, easeOut } from './util.js';

export const PL = {
  maxHp: 100, maxSt: 100, stRegen: 55, stDelay: 0.55,
  speed: 250, blockSpeed: 110, healSpeed: 60,
  r: 18, h: 100,
  light: [
    { anim: 'l1', wind: 0.12, act: 0.08, rec: 0.26, dmg: 9, post: 7, reach: 66, arc: 1.15, lunge: 26, st: 12 },
    { anim: 'l2', wind: 0.11, act: 0.08, rec: 0.26, dmg: 9, post: 7, reach: 66, arc: 1.15, lunge: 26, st: 12 },
    { anim: 'l3', wind: 0.17, act: 0.09, rec: 0.36, dmg: 13, post: 11, reach: 80, arc: 0.45, lunge: 44, st: 15 },
  ],
  heavy: { anim: 'heavy', wind: 0.46, act: 0.1, rec: 0.44, dmg: 26, post: 24, reach: 78, arc: 0.7, lunge: 44, st: 28, heavy: true },
  roll: { dur: 0.5, dist: 210, iframes: 0.34, st: 20 },
  heal: { dur: 1.0, at: 0.55, amount: 45 },
  jump: { v: 640, st: 10 },
  gravity: 2100,
  parryLock: 0.28, // после промаха парирования — пауза, чтобы нельзя было долбить кнопку
  buffer: 0.18,
  turn: 16,        // рад/с — поворот героя
};

// Ширина дуги удара по анимации (половина угла, радианы)
const ARC = {
  slash: 1.15, back: 1.15, sweep: 1.35, thrust: 0.38, overhead: 0.5, upper: 0.55, grab: 0.5, kick: 0.6, bash: 0.7,
  stomp: Math.PI, roar: Math.PI, cast: Math.PI, leap: Math.PI, bite: 0.6, swipe: 1.0, pounce: 0.6, tail: Math.PI,
  l1: 1.15, l2: 1.15, l3: 0.4, heavy: 0.6, throw: 0.5, bow: 0.5,
};
export const stepArc = (st) => (st.around || st.leap ? Math.PI : st.arc ?? ARC[st.anim] ?? 0.8);

export const angDiff = (a, b) => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};
const turnTo = (cur, target, max) => {
  const d = angDiff(target, cur);
  return cur + clamp(d, -max, max);
};

// Попадает ли круг (tx, ty, tr) в сектор
export function inSector(ax, ay, ang, radius, arc, tx, ty, tr) {
  const dx = tx - ax, dy = ty - ay, d = Math.hypot(dx, dy);
  if (d - tr > radius) return false;
  if (arc >= Math.PI - 0.01 || d < tr) return true;
  const da = Math.abs(angDiff(Math.atan2(dy, dx), ang));
  return da <= arc + Math.asin(Math.min(1, tr / d));
}

// ---------------------------------------------------------------- Мир
export class World {
  constructor({ enemies, settings, radius = 640, seed = 1, maxAttackers = 1 }) {
    this.settings = Object.assign({ parryWindow: 0.17, dodgeWindow: 0.15, damageTaken: 1, staminaCost: 1, flasks: 3 }, settings || {});
    this.R = radius;
    this.cx = radius + 200;
    this.cy = radius + 200;
    this.size = (radius + 200) * 2;
    this.rng = makeRng(seed);
    this.t = 0;
    this.events = [];
    this.projectiles = [];
    this.hazards = [];
    this.hitstop = 0;
    this.slowT = 0;
    this.timeScale = 1;
    this.result = null;
    this.endT = 0;
    this.maxAttackers = maxAttackers;
    this.player = new Player(this, this.cx - 240, this.cy);
    const n = enemies.length;
    this.enemies = enemies.map((d, i) => new Enemy(this, d, this.cx + 240, this.cy + (i - (n - 1) / 2) * 150, i));
    this.stats = { parries: 0, perfectDodges: 0, blocks: 0, hitsTaken: 0, crits: 0, time: 0 };
  }

  emit(type, data = {}) {
    this.events.push(Object.assign({ type }, data));
  }

  living() {
    return this.enemies.filter((e) => e.state !== 'dead');
  }

  nearestEnemy(x, y) {
    let best = null, bd = Infinity;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  attackersNow() {
    let n = 0;
    for (const e of this.enemies) if (e.token) n++;
    return n;
  }

  // удержать внутри круглой арены
  clampPos(e) {
    const dx = e.x - this.cx, dy = e.y - this.cy;
    const d = Math.hypot(dx, dy), max = this.R - e.r;
    if (d > max) {
      e.x = this.cx + dx / d * max;
      e.y = this.cy + dy / d * max;
      return true;
    }
    return false;
  }

  inside(x, y, r = 0) {
    return Math.hypot(x - this.cx, y - this.cy) <= this.R - r;
  }

  // dt — уже с учётом скорости игры; замедление и стоп-кадр считаются здесь.
  step(dt, input) {
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      this.player.collectInput(input, 0);
      return;
    }
    if (this.slowT > 0) {
      this.slowT -= dt;
      this.timeScale = this.slowT > 0 ? 0.3 : 1;
    }
    const sdt = dt * this.timeScale;
    this.t += sdt;
    if (!this.result) this.stats.time += sdt;
    this.player.update(sdt, input);
    for (const e of this.enemies) e.update(sdt);
    this.updateProjectiles(sdt);
    this.updateHazards(sdt);
    this.separate();
    this.computeThreat();
    if (!this.result) {
      if (this.player.state === 'dead') {
        this.endT += dt;
        if (this.endT > 2.6) this.result = 'lose';
      } else if (this.living().length === 0) {
        this.endT += dt;
        if (this.endT > 2.2) this.result = 'win';
      }
    }
  }

  separate() {
    const p = this.player;
    const bodies = this.enemies.filter((e) => e.state !== 'dead' && !e.ghost && e.z < 40);
    for (const e of bodies) {
      if (p.state === 'roll' || p.z > 60) continue;
      const min = e.r + p.r;
      const dx = p.x - e.x, dy = p.y - e.y;
      const d = Math.hypot(dx, dy);
      if (d < min) {
        const nx = d > 0.01 ? dx / d : Math.cos(e.ang + Math.PI), ny = d > 0.01 ? dy / d : Math.sin(e.ang + Math.PI);
        const push = min - d;
        const share = e.state === 'attack' || e.def.scale > 1.3 ? 0.85 : 0.5;
        p.x += nx * push * share; p.y += ny * push * share;
        e.x -= nx * push * (1 - share); e.y -= ny * push * (1 - share);
        if (this.clampPos(p)) { e.x = p.x - nx * min; e.y = p.y - ny * min; }
        this.clampPos(e);
      }
    }
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j];
        const min = (a.r + b.r) * 0.9;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d < min) {
          const nx = d > 0.01 ? dx / d : 1, ny = d > 0.01 ? dy / d : 0;
          const push = (min - d) / 2;
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
          this.clampPos(a); this.clampPos(b);
        }
      }
    }
  }

  // ---------- Снаряды
  spawnProjectile(o) {
    this.projectiles.push(Object.assign({ vx: 0, vy: 0, z: 50, vz: 0, grav: 0, r: 8, life: 4, owner: 'enemy', t: 0 }, o));
  }

  updateProjectiles(dt) {
    const p = this.player;
    for (const pr of this.projectiles) {
      pr.t += dt;
      pr.life -= dt;
      if (pr.ring) { this.updateRing(pr, dt); continue; }
      pr.vz -= pr.grav * dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.z += pr.vz * dt;
      if (pr.z <= 0 && pr.grav) {
        pr.life = 0;
        if (pr.onGround) this.spawnHazard(Object.assign({ x: pr.x, y: pr.y }, pr.onGround));
        else this.emit('fizzle', { x: pr.x, y: pr.y, kind: pr.kind });
        // навесная стрела попадает, если упала рядом
        if (!pr.onGround && pr.owner === 'enemy' && Math.hypot(p.x - pr.x, p.y - pr.y) < p.r + pr.r + 6) {
          p.takeHit({ dmg: pr.dmg, x: pr.x - pr.vx * 0.05, y: pr.y - pr.vy * 0.05, kind: 'proj', enemy: pr.from, noParry: true, stMul: 0.8 });
        }
        continue;
      }
      if (!this.inside(pr.x, pr.y, -40)) {
        pr.life = 0;
        this.emit('fizzle', { x: pr.x, y: pr.y, kind: pr.kind });
      }
      if (pr.life <= 0) continue;
      if (pr.owner === 'enemy') {
        const hitZ = pr.grav ? pr.z < 70 : pr.z < p.z + PL.h * 0.9 && pr.z + 10 > p.z;
        if (hitZ && Math.hypot(pr.x - p.x, pr.y - p.y) < p.r + pr.r) {
          const res = p.takeHit({
            dmg: pr.dmg, perilous: pr.perilous, low: pr.low, x: pr.x - pr.vx * 0.05, y: pr.y - pr.vy * 0.05, kind: 'proj',
            noParry: pr.noParry || pr.grav, enemy: pr.from, stMul: 0.8,
          });
          if (res === 'parry' && !pr.noReflect) {
            // отражение — обратно в того, кто стрелял
            const from = pr.from;
            const sp = Math.hypot(pr.vx, pr.vy) * 1.25;
            const tx = from && from.state !== 'dead' ? from.x : pr.x - pr.vx, ty = from && from.state !== 'dead' ? from.y : pr.y - pr.vy;
            const d = Math.hypot(tx - pr.x, ty - pr.y) || 1;
            pr.owner = 'player';
            pr.vx = (tx - pr.x) / d * sp;
            pr.vy = (ty - pr.y) / d * sp;
            pr.grav = 0; pr.vz = 0; pr.z = 50;
            pr.dmg *= 2.2;
            pr.life = 3;
            this.emit('reflect', { x: pr.x, y: pr.y });
          } else if (res !== 'dodge' && res !== 'perfect' && res !== 'jumped' && res !== 'immune') {
            pr.life = 0;
            if (pr.onGround && res === 'hit') this.spawnHazard(Object.assign({ x: pr.x, y: pr.y }, pr.onGround));
          }
        }
      } else {
        for (const e of this.enemies) {
          if (!e.hittable()) continue;
          if (Math.hypot(pr.x - e.x, pr.y - e.y) < e.r + pr.r) {
            e.takeHit({ dmg: pr.dmg, post: pr.dmg * 1.4, heavy: true, x: pr.x - pr.vx * 0.05, y: pr.y - pr.vy * 0.05, proj: true });
            pr.life = 0;
            break;
          }
        }
      }
    }
    this.projectiles = this.projectiles.filter((pr) => pr.life > 0);
  }

  // Волна по земле — расширяющееся кольцо (или его часть). Перепрыгивается.
  updateRing(pr, dt) {
    const p = this.player;
    pr.rad += pr.speed * dt;
    if (pr.rad > this.R * 2.2) pr.life = 0;
    if (pr.hitDone || pr.life <= 0) return;
    const dx = p.x - pr.x, dy = p.y - pr.y, d = Math.hypot(dx, dy);
    if (Math.abs(d - pr.rad) > pr.thick + p.r) return;
    if (pr.half < Math.PI && Math.abs(angDiff(Math.atan2(dy, dx), pr.ang)) > pr.half + 0.1) return;
    const res = p.takeHit({ dmg: pr.dmg, perilous: pr.perilous, low: true, x: pr.x, y: pr.y, kind: 'area', enemy: pr.from });
    if (res !== 'immune') pr.hitDone = true;
  }

  // ---------- Зоны на земле (столбы огня, молнии и т. п.)
  spawnHazard(o) {
    this.hazards.push(Object.assign({ t: 0, delay: 0.8, active: 0.25, w: 90, h: 400, dmg: 20, perilous: true, kind: 'fire', done: false }, o));
  }

  updateHazards(dt) {
    const p = this.player;
    for (const hz of this.hazards) {
      hz.t += dt;
      if (hz.t >= hz.delay && !hz.fired) {
        hz.fired = true;
        this.emit('erupt', { x: hz.x, y: hz.y, kind: hz.kind });
      }
      if (hz.fired && !hz.done && hz.t <= hz.delay + hz.active) {
        if (Math.hypot(p.x - hz.x, p.y - hz.y) < hz.w / 2 + p.r && p.z < hz.h) {
          const res = p.takeHit({ dmg: hz.dmg, perilous: hz.perilous, low: hz.low, x: hz.x, y: hz.y, kind: 'area', knock: hz.knock });
          if (res !== 'immune') hz.done = true;
        }
      }
    }
    this.hazards = this.hazards.filter((hz) => hz.t < hz.delay + hz.active + (hz.linger || 0.4));
  }

  // ---------- Ближайшая угроза: для подсказок и для бота в тестах
  computeThreat() {
    const p = this.player;
    let best = null;
    const consider = (t, parryable, perilous, src, low) => {
      if (t < 0) return;
      if (!best || t < best.t) best = { t, parryable, perilous, src, low: !!low };
    };
    for (const e of this.enemies) {
      if (e.state !== 'attack' || !e.step) continue;
      const st = e.step;
      if (st.proj || st.area || st.roar || !st.dmg || e.hitDone) continue;
      const dx = p.x - e.x, dy = p.y - e.y;
      const gap = Math.hypot(dx, dy) - e.r - p.r;
      let tHit;
      if (e.phase === 'wind') tHit = (st.wind / e.spd) - e.phaseT;
      else if (e.phase === 'act') tHit = 0.01;
      else continue;
      const reach = st.leap ? st.reach + 600 : st.reach + (st.lunge || 0) + (st.dash || 0) + 30;
      if (gap > reach) continue;
      const arc = stepArc(st);
      if (arc < Math.PI && !st.leap) {
        const margin = e.phase === 'wind' && e.phaseT < (st.wind / e.spd) * (st.track ?? 0.7) ? 0.9 : 0.25;
        if (Math.abs(angDiff(Math.atan2(dy, dx), e.ang)) > arc + margin) continue;
      }
      consider(tHit, !st.perilous && !st.noParry, !!st.perilous, e, st.low);
    }
    for (const pr of this.projectiles) {
      if (pr.owner !== 'enemy') continue;
      if (pr.ring) {
        if (pr.hitDone) continue;
        const d = Math.hypot(p.x - pr.x, p.y - pr.y);
        if (pr.half < Math.PI && Math.abs(angDiff(Math.atan2(p.y - pr.y, p.x - pr.x), pr.ang)) > pr.half + 0.1) continue;
        const t = (d - pr.rad - pr.thick - p.r) / pr.speed;
        if (t > -0.02) consider(Math.max(0.005, t), false, !!pr.perilous, pr, true);
        continue;
      }
      const v2 = pr.vx * pr.vx + pr.vy * pr.vy;
      if (v2 < 1) continue;
      const rx = p.x - pr.x, ry = p.y - pr.y;
      const tc = (rx * pr.vx + ry * pr.vy) / v2;
      if (tc <= 0) continue;
      const mx = rx - pr.vx * tc, my = ry - pr.vy * tc;
      if (Math.hypot(mx, my) > p.r + pr.r + 8) continue;
      const t = tc - (p.r + pr.r) / Math.sqrt(v2);
      consider(Math.max(0.005, t), !pr.perilous && !pr.noParry && !pr.grav, !!pr.perilous, pr, pr.low);
    }
    for (const hz of this.hazards) {
      if (hz.fired) continue;
      if (Math.hypot(p.x - hz.x, p.y - hz.y) > hz.w / 2 + p.r + 30) continue;
      consider(hz.delay - hz.t, false, true, hz, hz.low);
    }
    this.threat = best;
  }
}

// ---------------------------------------------------------------- Герой
export class Player {
  constructor(world, x, y) {
    this.world = world;
    this.x = x; this.y = y; this.z = 0; this.vz = 0;
    this.vx = 0; this.vy = 0;
    this.kx = 0; this.ky = 0;
    this.r = PL.r; this.h = PL.h;
    this.ang = 0;
    this.hp = PL.maxHp; this.maxHp = PL.maxHp;
    this.st = PL.maxSt; this.maxSt = PL.maxSt;
    this.stDelayT = 0;
    this.state = 'idle'; this.t = 0;
    this.flasks = world.settings.flasks;
    this.maxFlasks = this.flasks;
    this.buf = {};
    this.parryT = 0; this.parryLock = 0; this.parryAge = 99;
    this.blocking = false;
    this.counterT = 0;
    this.invulnT = 0;
    this.combo = 0;
    this.lock = null;
    this.mx = 0; this.my = 0;
    this.lastHitT = -9;
  }

  hurtH() {
    if (this.state === 'roll') return 58;
    if (this.state === 'knockdown') return 30;
    return this.h;
  }

  setState(s) {
    this.state = s;
    this.t = 0;
  }

  free() {
    return this.state === 'idle' || this.state === 'move';
  }

  useSt(n) {
    this.st -= n * this.world.settings.staminaCost;
    this.stDelayT = PL.stDelay;
  }

  canSpend() {
    return this.st > 1;
  }

  collectInput(input, dt) {
    for (const k of ['light', 'heavy', 'dodge', 'heal', 'jump']) {
      if (input.pressed[k]) this.buf[k] = PL.buffer;
      else if (this.buf[k] > 0) this.buf[k] -= dt;
    }
    if (input.pressed.block) this.parryPress = true;
    if (input.pressed.lock) this.lockPress = true;
    if (input.pressed.lockNext) this.lockNext = input.pressed.lockNext;
  }

  take(k) {
    if (this.buf[k] > 0) {
      this.buf[k] = 0;
      return true;
    }
    return false;
  }

  // ---------- захват цели
  updateLock() {
    const w = this.world;
    if (this.lock && this.lock.state === 'dead') {
      const next = w.nearestEnemy(this.x, this.y);
      this.lock = next || null;
      if (next) w.emit('lockOn', { enemy: next });
    }
    if (this.lockPress) {
      this.lockPress = false;
      if (this.lock) {
        this.lock = null;
        w.emit('lockOff', {});
      } else {
        // ближайший с учётом направления взгляда
        let best = null, bs = Infinity;
        for (const e of w.enemies) {
          if (e.state === 'dead') continue;
          const d = Math.hypot(e.x - this.x, e.y - this.y);
          const da = Math.abs(angDiff(Math.atan2(e.y - this.y, e.x - this.x), this.ang));
          const score = d * (1 + da * 0.6);
          if (score < bs) { bs = score; best = e; }
        }
        this.lock = best;
        if (best) w.emit('lockOn', { enemy: best });
      }
    }
    if (this.lockNext) {
      const dir = this.lockNext;
      this.lockNext = 0;
      if (this.lock) {
        const alive = w.enemies.filter((e) => e.state !== 'dead' && e !== this.lock);
        if (alive.length) {
          // следующая цель по часовой (dir > 0) или против
          const base = Math.atan2(this.lock.y - this.y, this.lock.x - this.x);
          let best = null, bd = Infinity;
          for (const e of alive) {
            let da = angDiff(Math.atan2(e.y - this.y, e.x - this.x), base) * dir;
            if (da <= 0) da += Math.PI * 2;
            if (da < bd) { bd = da; best = e; }
          }
          this.lock = best;
          w.emit('lockOn', { enemy: best });
        }
      }
    }
  }

  target() {
    return this.lock || this.world.nearestEnemy(this.x, this.y);
  }

  update(dt, input) {
    const w = this.world;
    this.collectInput(input, dt);
    this.t += dt;
    this.parryAge += dt;
    if (this.parryT > 0) this.parryT -= dt;
    if (this.parryLock > 0) this.parryLock -= dt;
    if (this.counterT > 0) this.counterT -= dt;
    if (this.invulnT > 0) this.invulnT -= dt;
    if (this.stDelayT > 0) this.stDelayT -= dt;
    let mx = input.moveX || 0, my = input.moveY || 0;
    const mlen = Math.hypot(mx, my);
    if (mlen < 0.22) { mx = 0; my = 0; } else if (mlen > 1) { mx /= mlen; my /= mlen; }
    this.mx = mx; this.my = my;
    this.updateLock();

    if (this.state === 'dead') {
      this.parryPress = false;
      return;
    }

    // выносливость
    if (this.stDelayT <= 0 && this.state !== 'roll' && this.state !== 'attack') {
      const mul = this.blocking ? 0.35 : 1;
      this.st = Math.min(this.maxSt, this.st + PL.stRegen * mul * dt);
    }

    // куда смотреть: на захваченную цель, иначе по правому стику или по ходу
    const rx = input.aimX || 0, ry = input.aimY || 0;
    const face = (rate = PL.turn) => {
      let want = null;
      if (this.lock) want = Math.atan2(this.lock.y - this.y, this.lock.x - this.x);
      else if (Math.hypot(rx, ry) > 0.5) want = Math.atan2(ry, rx);
      else if (mx || my) want = Math.atan2(my, mx);
      if (want !== null) this.ang = turnTo(this.ang, want, rate * dt);
    };

    // парирование: нажатие LB
    if (this.parryPress) {
      this.parryPress = false;
      const ok = this.free() || (this.state === 'attack' && this.phase === 'rec');
      if (ok && this.parryLock <= 0) {
        if (this.state === 'attack') this.setState('idle');
        this.parryT = w.settings.parryWindow;
        this.parryLock = w.settings.parryWindow + PL.parryLock;
        this.parryAge = 0;
        w.emit('parryTry', { x: this.x, y: this.y });
      }
    }

    this.vx = 0; this.vy = 0;
    switch (this.state) {
      case 'idle':
      case 'move': {
        face();
        this.blocking = !!(input.held && input.held.block) && this.z === 0;
        if (this.tryActions()) break;
        const sp = this.blocking ? PL.blockSpeed : PL.speed;
        this.vx = mx * sp; this.vy = my * sp;
        this.x += this.vx * dt; this.y += this.vy * dt;
        this.state = mx || my ? 'move' : 'idle';
        break;
      }
      case 'attack': this.updateAttack(dt); break;
      case 'roll': {
        const r = PL.roll;
        const k = clamp(this.t / r.dur, 0, 1);
        const v = (r.dist / r.dur) * 2 * (1 - k);
        this.vx = Math.cos(this.rollDir) * v; this.vy = Math.sin(this.rollDir) * v;
        this.x += this.vx * dt; this.y += this.vy * dt;
        if (this.lock) face(PL.turn * 0.5);
        if (this.t >= r.dur) {
          this.setState('idle');
          face(99);
          this.tryActions();
        } else if (this.t > r.dur * 0.75 && (this.buf.light > 0 || this.buf.heavy > 0)) {
          // поздняя отмена кувырка атакой
          this.setState('idle');
          face(99);
          this.tryActions();
        }
        break;
      }
      case 'jump': {
        this.vz -= PL.gravity * dt;
        this.z += this.vz * dt;
        face();
        this.vx = mx * PL.speed * 0.85; this.vy = my * PL.speed * 0.85;
        this.x += this.vx * dt; this.y += this.vy * dt;
        if (this.z <= 0) {
          this.z = 0; this.vz = 0;
          this.setState('idle');
          w.emit('land', { x: this.x, y: this.y });
        }
        break;
      }
      case 'heal': {
        face(PL.turn * 0.4);
        this.vx = mx * PL.healSpeed; this.vy = my * PL.healSpeed;
        this.x += this.vx * dt; this.y += this.vy * dt;
        if (!this.healed && this.t >= PL.heal.at) {
          this.healed = true;
          this.hp = Math.min(this.maxHp, this.hp + PL.heal.amount);
          w.emit('healed', { x: this.x, y: this.y });
        }
        if (this.t >= PL.heal.dur) this.setState('idle');
        break;
      }
      case 'hitstun':
      case 'guardbreak':
      case 'knockdown': {
        const dur = this.state === 'hitstun' ? this.stunDur : this.state === 'guardbreak' ? 0.95 : 1.15;
        if (this.t >= dur) {
          if (this.state === 'knockdown') this.invulnT = 0.35;
          this.setState('idle');
        }
        break;
      }
      case 'stagger': // отбито противником
        if (this.t >= 0.6) this.setState('idle');
        break;
    }
    if (this.kx || this.ky) {
      this.x += this.kx * dt; this.y += this.ky * dt;
      const f = Math.pow(0.02, dt);
      this.kx *= f; this.ky *= f;
      if (Math.hypot(this.kx, this.ky) < 4) { this.kx = 0; this.ky = 0; }
    }
    if (!this.free()) this.blocking = false;
    if (this.z > 0 && this.state !== 'jump') {
      this.vz -= PL.gravity * dt;
      this.z = Math.max(0, this.z + this.vz * dt);
    }
    w.clampPos(this);
  }

  tryActions() {
    const w = this.world;
    if (this.take('dodge') && this.canSpend()) {
      this.useSt(PL.roll.st);
      this.rollDir = this.mx || this.my ? Math.atan2(this.my, this.mx) : this.ang + Math.PI;
      this.perfectUsed = false;
      this.setState('roll');
      w.emit('roll', { x: this.x, y: this.y });
      return true;
    }
    if (this.take('heal')) {
      if (this.flasks > 0) {
        this.flasks--;
        this.healed = false;
        this.setState('heal');
        w.emit('drink', { x: this.x, y: this.y });
        return true;
      }
      w.emit('noFlask', { x: this.x, y: this.y });
    }
    if (this.take('heavy') && this.canSpend()) {
      this.startAttack(PL.heavy);
      return true;
    }
    if (this.take('light') && this.canSpend()) {
      this.combo = 0;
      this.startAttack(PL.light[0]);
      return true;
    }
    if (this.take('jump') && this.canSpend() && this.z === 0) {
      this.useSt(PL.jump.st);
      this.vz = PL.jump.v;
      this.z = 1;
      this.setState('jump');
      w.emit('jump', { x: this.x, y: this.y });
      return true;
    }
    return false;
  }

  // мягкое наведение без захвата: развернуться к противнику, который почти перед нами
  softAim() {
    if (this.lock) {
      this.ang = Math.atan2(this.lock.y - this.y, this.lock.x - this.x);
      return;
    }
    const w = this.world;
    let best = null, bs = Infinity;
    for (const e of w.enemies) {
      if (e.state === 'dead') continue;
      const d = Math.hypot(e.x - this.x, e.y - this.y) - e.r - this.r;
      const da = Math.abs(angDiff(Math.atan2(e.y - this.y, e.x - this.x), this.ang));
      if (d < 200 && da < 1.2 && d + da * 120 < bs) { bs = d + da * 120; best = e; }
    }
    if (best) this.ang = Math.atan2(best.y - this.y, best.x - this.x);
  }

  startAttack(a) {
    this.useSt(a.st);
    this.atk = a;
    this.phase = 'wind';
    this.phaseT = 0;
    this.hitSet = new Set();
    this.softAim();
    this.setState('attack');
    this.world.emit('swing', { x: this.x, y: this.y, heavy: !!a.heavy });
  }

  updateAttack(dt) {
    const a = this.atk;
    this.phaseT += dt;
    if (this.phase === 'wind') {
      if (this.lock) this.ang = turnTo(this.ang, Math.atan2(this.lock.y - this.y, this.lock.x - this.x), PL.turn * dt);
      if (this.phaseT >= a.wind) { this.phase = 'act'; this.phaseT = 0; }
    } else if (this.phase === 'act') {
      // рывок вперёд, но не сквозь противника
      let step = (a.lunge / a.act) * dt;
      for (const e of this.world.enemies) {
        if (e.state === 'dead') continue;
        const dx = e.x - this.x, dy = e.y - this.y;
        const along = dx * Math.cos(this.ang) + dy * Math.sin(this.ang);
        const gap = Math.hypot(dx, dy) - e.r - this.r;
        if (along > 0 && gap < 40) step = Math.min(step, Math.max(0, gap - 4));
      }
      this.x += Math.cos(this.ang) * step;
      this.y += Math.sin(this.ang) * step;
      this.checkHits(a);
      if (this.phaseT >= a.act) { this.phase = 'rec'; this.phaseT = 0; }
    } else {
      // восстановление: можно продолжить серию или отменить кувырком
      if (this.buf.dodge > 0 && this.phaseT > a.rec * 0.25) {
        this.setState('idle');
        this.tryActions();
        return;
      }
      if (this.phaseT > a.rec * 0.3) {
        if (!a.heavy && this.combo < 2 && this.buf.light > 0 && this.canSpend()) {
          this.buf.light = 0;
          this.combo++;
          this.startAttack(PL.light[this.combo]);
          return;
        }
        if (this.buf.heavy > 0 && this.canSpend()) {
          this.buf.heavy = 0;
          this.startAttack(PL.heavy);
          return;
        }
      }
      if (this.phaseT >= a.rec) {
        this.setState('idle');
        this.tryActions();
      }
    }
  }

  checkHits(a) {
    const w = this.world;
    for (const e of w.enemies) {
      if (this.hitSet.has(e) || !e.hittable()) continue;
      if (!inSector(this.x, this.y, this.ang, this.r + a.reach, a.arc, e.x, e.y, e.r)) continue;
      if (this.z + 70 < e.z || this.z > e.z + e.h) continue;
      this.hitSet.add(e);
      const counter = this.counterT > 0;
      if (counter) this.counterT = 0;
      e.takeHit({
        dmg: a.dmg * (counter ? 1.5 : 1),
        post: a.post * (counter ? 2 : 1),
        heavy: !!a.heavy,
        x: this.x, y: this.y,
        counter,
      });
    }
  }

  // Удар по герою. Возвращает, чем кончилось.
  takeHit(src) {
    const w = this.world;
    if (this.state === 'dead') return 'immune';
    const toSrc = Math.atan2(src.y - this.y, src.x - this.x);
    const front = Math.abs(angDiff(toSrc, this.ang)) < 1.75;
    // кувырок: неуязвимость, а в самом начале — точное уклонение
    if (this.state === 'roll' && this.t <= PL.roll.iframes) {
      if (this.t <= w.settings.dodgeWindow && !this.perfectUsed) {
        this.perfectUsed = true;
        this.counterT = 1.4;
        this.st = this.maxSt;
        w.slowT = 0.45;
        w.timeScale = 0.3;
        w.stats.perfectDodges++;
        if (src.enemy) src.enemy.addPosture(12);
        w.emit('perfectDodge', { x: this.x, y: this.y });
        return 'perfect';
      }
      w.emit('dodge', { x: this.x, y: this.y });
      return 'dodge';
    }
    if (this.invulnT > 0 || (this.state === 'knockdown' && this.t < 0.9)) return 'immune';
    if (src.low && this.z > 34) {
      w.emit('jumpOver', { x: this.x, y: this.y });
      return 'jumped';
    }
    const parryable = !src.perilous && !src.noParry;
    const blockable = !src.perilous;
    if (this.parryT > 0 && front && parryable) {
      this.parryT = 0;
      this.parryLock = 0.08;
      w.stats.parries++;
      w.hitstop = 0.07;
      if (src.enemy) src.enemy.onParried(src);
      w.emit('parry', { x: this.x + Math.cos(toSrc) * 26, y: this.y + Math.sin(toSrc) * 26, src: src.kind });
      return 'parry';
    }
    const isBlocking = (this.blocking || this.parryT > 0) && front && blockable && this.z === 0 && (this.free() || this.parryT > 0);
    const dmg = src.dmg * w.settings.damageTaken;
    if (isBlocking) {
      const cost = src.dmg * 1.6 * (src.stMul || 1);
      this.st -= cost * w.settings.staminaCost;
      this.stDelayT = PL.stDelay;
      const kv = Math.min(260, 60 + src.dmg * 6);
      this.kx = -Math.cos(toSrc) * kv; this.ky = -Math.sin(toSrc) * kv;
      w.stats.blocks++;
      if (this.st < 0) {
        this.st = 0;
        this.hp -= dmg * 0.5;
        this.setState('guardbreak');
        w.emit('guardBreak', { x: this.x, y: this.y });
        if (this.hp <= 0) this.die();
        return 'guardbreak';
      }
      this.state = 'idle';
      w.emit('block', { x: this.x + Math.cos(toSrc) * 24, y: this.y + Math.sin(toSrc) * 24, dmg: src.dmg });
      return 'block';
    }
    // попадание
    this.hp -= dmg;
    this.lastHitT = w.t;
    w.stats.hitsTaken++;
    this.blocking = false;
    this.parryT = 0;
    w.hitstop = Math.max(w.hitstop, 0.06);
    w.emit('hurt', { x: this.x, y: this.y, dmg, perilous: !!src.perilous });
    if (this.hp <= 0) {
      this.die();
      return 'hit';
    }
    const away = toSrc + Math.PI;
    if (src.knock || dmg >= 30) {
      this.setState('knockdown');
      this.kx = Math.cos(away) * 320; this.ky = Math.sin(away) * 320;
      this.vz = 260;
      this.z = Math.max(this.z, 1);
    } else {
      this.setState('hitstun');
      this.stunDur = 0.32 + Math.min(0.25, dmg / 120);
      const kv = 90 + dmg * 5;
      this.kx = Math.cos(away) * kv; this.ky = Math.sin(away) * kv;
    }
    return 'hit';
  }

  die() {
    this.hp = 0;
    this.setState('dead');
    this.world.emit('playerDeath', { x: this.x, y: this.y });
  }

  // Противник отбил удар героя
  deflected() {
    this.setState('stagger');
  }
}

// ---------------------------------------------------------------- Противник
const DEF_DEFAULTS = {
  scale: 1, hp: 100, post: 80, speed: 1, move: 120, prefDist: 40, aggr: 0.55, rest: [0.6, 1.4],
  flinch: true, guard: 0, deflect: false, evade: 0, armor: false, body: 'human', phases: [], turn: 5,
};

export function bodySize(def) {
  const s = def.scale || 1;
  if (def.body === 'beast') return { r: 30 * s, h: 72 * s };
  return { r: 19 * s * (def.bulk || 1), h: 104 * s };
}

export class Enemy {
  constructor(world, def, x, y, idx) {
    this.world = world;
    this.def = def = Object.assign({}, DEF_DEFAULTS, def);
    this.idx = idx;
    const sz = bodySize(def);
    this.r = sz.r; this.h = sz.h;
    this.x = x; this.y = y; this.z = 0; this.vz = 0;
    world.clampPos(this);
    this.ang = Math.PI;
    this.maxHp = def.hp; this.hp = def.hp;
    this.maxPost = def.post; this.post = 0; this.postDelay = 0;
    this.spd = def.speed;
    this.aggr = def.aggr;
    this.moves = def.moves.slice();
    this.bossPhase = 0;
    this.state = 'idle'; this.t = 0;
    this.restT = 0.8 + idx * 0.7;
    this.cds = {};
    this.thinkT = 0;
    this.walk = { mode: 'idle', side: 1 };
    this.vx = 0; this.vy = 0;
    this.kx = 0; this.ky = 0;
    this.ghost = !!def.ghost;
    this.token = false;
    this.lastHitT = -9;
    this.aura = null;
  }

  rng() { return this.world.rng(); }

  setState(s) {
    if (this.token && s !== 'attack') this.token = false;
    this.state = s;
    this.t = 0;
  }

  hittable() {
    return this.state !== 'dead' && this.state !== 'transition' && this.state !== 'evade' && !(this.blinkT > 0.1);
  }

  gap() {
    const p = this.world.player;
    return Math.hypot(p.x - this.x, p.y - this.y) - this.r - p.r;
  }

  angToPlayer() {
    const p = this.world.player;
    return Math.atan2(p.y - this.y, p.x - this.x);
  }

  addPosture(v) {
    if (this.state === 'dead' || this.state === 'broken') return;
    this.post += v;
    this.postDelay = 1.6;
    if (this.post >= this.maxPost) this.breakPosture();
  }

  breakPosture() {
    this.post = this.maxPost;
    this.setState('broken');
    this.world.emit('postureBreak', { x: this.x, y: this.y, enemy: this });
  }

  update(dt) {
    const w = this.world, d = this.def;
    this.t += dt;
    this.vx = 0; this.vy = 0;
    if (this.blinkT > 0) this.blinkT -= dt;
    for (const k in this.cds) this.cds[k] -= dt;
    if (this.state === 'dead') return;
    if (this.postDelay > 0) this.postDelay -= dt;
    else if (this.state !== 'broken') this.post = Math.max(0, this.post - this.maxPost * (0.08 + 0.12 * this.hp / this.maxHp) * dt);

    if (this.z > 0 && !(this.state === 'attack' && this.step && this.step.leap && this.phase === 'wind')) {
      this.vz -= PL.gravity * dt;
      this.z = Math.max(0, this.z + this.vz * dt);
    }
    if (this.kx || this.ky) {
      this.x += this.kx * dt; this.y += this.ky * dt;
      const f = Math.pow(0.01, dt);
      this.kx *= f; this.ky *= f;
      if (Math.hypot(this.kx, this.ky) < 5) { this.kx = 0; this.ky = 0; }
    }

    switch (this.state) {
      case 'idle':
      case 'move':
        this.ang = turnTo(this.ang, this.angToPlayer(), d.turn * this.spd * dt);
        this.think(dt);
        break;
      case 'attack':
        this.updateAttack(dt);
        break;
      case 'stagger':
        if (this.t >= this.stunDur) this.setState('idle');
        break;
      case 'parried':
        if (this.t >= this.stunDur) { this.setState('idle'); this.restT = 0.2; }
        break;
      case 'broken':
        if (this.t >= 2.3) {
          this.post = this.maxPost * 0.5;
          this.setState('idle');
          this.restT = 0.1;
        }
        break;
      case 'evade': {
        const k = this.t / 0.38;
        const v = (170 / 0.38) * 2 * (1 - k);
        this.x += Math.cos(this.evadeDir) * v * dt;
        this.y += Math.sin(this.evadeDir) * v * dt;
        if (this.t >= 0.38) { this.setState('idle'); this.restT = 0.15; }
        break;
      }
      case 'transition':
        if (this.t >= 1.3) {
          this.applyPhase();
          this.setState('idle');
          this.restT = 0.2;
        }
        break;
    }
    w.clampPos(this);
  }

  think(dt) {
    const w = this.world, p = w.player, d = this.def;
    const gap = this.gap();
    if (this.restT > 0) this.restT -= dt;
    this.thinkT -= dt;

    // увернуться от замаха героя — назад и вбок
    if (d.evade && p.state === 'attack' && p.phase === 'wind' && gap < 120 && !this.evadeChecked) {
      this.evadeChecked = true;
      if (this.rng() < d.evade) {
        this.evadeDir = this.angToPlayer() + Math.PI + (this.rng() < 0.5 ? -0.7 : 0.7);
        this.setState('evade');
        w.emit('evade', { x: this.x, y: this.y });
        return;
      }
    }
    if (p.state !== 'attack') this.evadeChecked = false;

    // атака
    const healing = p.state === 'heal';
    const ready = (this.restT <= 0 || (healing && this.restT < 0.5)) && w.attackersNow() < w.maxAttackers;
    let approach = false;
    if (ready) {
      const usable = this.moves.filter((m) => (this.cds[m.id] || 0) <= 0 && (m.ph || 0) <= this.bossPhase && m.w !== 0);
      const facing = Math.abs(angDiff(this.angToPlayer(), this.ang)) < 0.9;
      const opts = facing ? usable.filter((m) => gap >= (m.min ?? -999) && gap <= (m.max ?? 9999)) : [];
      if (opts.length) {
        const m = this.world.rng.weighted(opts, (x) => x.w ?? 1);
        this.startMove(m);
        return;
      }
      if (usable.some((m) => gap > (m.max ?? 9999))) approach = true;
    }

    // перемещение: подойти, отойти, кружить вокруг героя
    if (approach && !(d.kite && gap < d.prefDist - 25)) {
      this.walk.mode = 'approach';
      this.thinkT = 0.15;
    } else if (this.thinkT <= 0) {
      this.thinkT = 0.3 + this.rng() * 0.5;
      const pref = d.prefDist;
      if (gap > pref + 25) this.walk.mode = 'approach';
      else if (gap < pref - 25 && (d.kite || this.rng() < 0.3)) this.walk.mode = 'retreat';
      else {
        const r = this.rng();
        this.walk.mode = r < 0.55 ? 'strafe' : 'idle';
        if (this.rng() < 0.35) this.walk.side *= -1;
      }
    }
    const a = this.angToPlayer();
    let dx = 0, dy = 0, sp = d.move * this.spd;
    switch (this.walk.mode) {
      case 'approach':
        if (gap < 4) break;
        dx = Math.cos(a); dy = Math.sin(a);
        break;
      case 'retreat':
        dx = -Math.cos(a); dy = -Math.sin(a); sp *= 0.7;
        // у стены — уходить вбок
        if (!w.inside(this.x + dx * 60, this.y + dy * 60, this.r)) { dx = -Math.sin(a) * this.walk.side; dy = Math.cos(a) * this.walk.side; }
        break;
      case 'strafe': {
        const keep = clamp((gap - d.prefDist) / 80, -0.6, 0.6);
        dx = -Math.sin(a) * this.walk.side + Math.cos(a) * keep;
        dy = Math.cos(a) * this.walk.side + Math.sin(a) * keep;
        const l = Math.hypot(dx, dy) || 1;
        dx /= l; dy /= l; sp *= 0.55;
        if (!w.inside(this.x + dx * 60, this.y + dy * 60, this.r)) this.walk.side *= -1;
        break;
      }
    }
    if (dx || dy) {
      this.vx = dx * sp; this.vy = dy * sp;
      this.x += this.vx * dt; this.y += this.vy * dt;
      this.state = 'move';
    } else if (this.state === 'move') this.state = 'idle';
  }

  startMove(m) {
    this.move = m;
    this.stepI = -1;
    this.setState('attack');
    this.token = true;
    if (m.cd) this.cds[m.id] = m.cd;
    this.nextStep();
  }

  nextStep() {
    this.stepI++;
    const st = this.move.steps[this.stepI];
    if (!st) {
      this.token = false;
      const r = this.def.rest;
      this.restT = (r[0] + this.rng() * (r[1] - r[0])) * (1.3 - this.aggr * 0.6);
      this.setState('idle');
      return;
    }
    this.step = st;
    this.phase = 'wind';
    this.phaseT = 0;
    this.hitDone = false;
    const w = this.world, p = w.player;
    if (st.teleport) {
      w.emit('blink', { x: this.x, y: this.y });
      let nx, ny;
      const dist = st.teleport === 'far' ? 420 : this.r + p.r + 40;
      if (st.teleport === 'behind' || st.teleport === 'front') {
        const base = st.teleport === 'behind' ? p.ang + Math.PI : p.ang;
        const tries = [0, 0.6, -0.6, 1.2, -1.2, Math.PI];
        for (const off of tries) {
          nx = p.x + Math.cos(base + off) * dist; ny = p.y + Math.sin(base + off) * dist;
          if (w.inside(nx, ny, this.r + 10)) break;
        }
      } else {
        for (let i = 0; i < 12; i++) {
          const a = this.rng() * Math.PI * 2;
          nx = p.x + Math.cos(a) * dist; ny = p.y + Math.sin(a) * dist;
          if (w.inside(nx, ny, this.r + 30)) break;
        }
      }
      this.x = nx; this.y = ny;
      w.clampPos(this);
      this.ang = this.angToPlayer();
      this.blinkT = 0.25;
      w.emit('blink', { x: this.x, y: this.y });
    }
    if (st.leap) { this.leapFrom = { x: this.x, y: this.y }; this.leapTo = null; }
    if (st.perilous) w.emit('peril', { x: this.x, y: this.y, enemy: this });
    w.emit('windup', { x: this.x, y: this.y, enemy: this, step: st });
  }

  updateAttack(dt) {
    const w = this.world, p = w.player, st = this.step, d = this.def;
    this.phaseT += dt;
    const wind = st.wind / this.spd, act = st.act / this.spd, rec = st.rec / this.spd;
    if (this.phase === 'wind') {
      const k = this.phaseT / wind;
      // доворот на героя во время замаха, потом направление фиксируется
      if (k < (st.track ?? 0.7)) this.ang = turnTo(this.ang, this.angToPlayer(), d.turn * 1.3 * this.spd * dt);
      if (st.step && k > 0.5 && this.gap() > st.reach * 0.6) {
        const v = st.step * dt / (wind * 0.5);
        this.x += Math.cos(this.ang) * v; this.y += Math.sin(this.ang) * v;
      }
      if (st.leap) {
        const lk = clamp((k - 0.25) / 0.75, 0, 1);
        if (lk > 0) {
          if (lk < 0.6 || !this.leapTo) {
            const a = Math.atan2(p.y - this.leapFrom.y, p.x - this.leapFrom.x);
            this.leapTo = { x: p.x - Math.cos(a) * this.r * 0.5, y: p.y - Math.sin(a) * this.r * 0.5 };
            this.ang = a;
          }
          const e = easeOut(lk);
          this.x = this.leapFrom.x + (this.leapTo.x - this.leapFrom.x) * e;
          this.y = this.leapFrom.y + (this.leapTo.y - this.leapFrom.y) * e;
          this.z = Math.sin(lk * Math.PI) * (st.leap || 220);
          if (lk >= 1) this.z = 0;
        }
      }
      if (this.phaseT >= wind) {
        this.phase = 'act';
        this.phaseT = 0;
        if (st.leap) this.z = 0;
        this.onActStart(st);
      }
    } else if (this.phase === 'act') {
      if (st.lunge || st.dash) {
        const dist = (st.lunge || 0) + (st.dash || 0);
        let v = (dist / act) * dt;
        if (!st.dash && this.gap() < 6) v = 0;
        this.x += Math.cos(this.ang) * v; this.y += Math.sin(this.ang) * v;
      }
      if (st.dmg && !st.proj && !st.area && !this.hitDone) this.checkHit(st);
      if (this.phaseT >= act) {
        this.phase = 'rec';
        this.phaseT = 0;
      }
    } else if (this.phaseT >= rec) {
      this.nextStep();
    }
  }

  onActStart(st) {
    const w = this.world, p = w.player;
    w.emit('eswing', { x: this.x, y: this.y, heavy: st.dmg >= 25, perilous: !!st.perilous, enemy: this, anim: st.anim });
    if (st.leap) w.emit('slam', { x: this.x, y: this.y, big: this.def.scale > 1.2 });
    if (st.proj) {
      const pr = st.proj;
      const n = pr.count || 1;
      const hx = this.x + Math.cos(this.ang) * (this.r + 10), hy = this.y + Math.sin(this.ang) * (this.r + 10);
      if (pr.kind === 'shock' || pr.kind === 'flamewave') {
        // волна по земле: кольцо от бойца (огненная — дугой вперёд)
        w.spawnProjectile({
          ring: true, x: this.x, y: this.y, rad: this.r, speed: pr.speed, thick: pr.r || 16, dmg: pr.dmg, kind: pr.kind,
          perilous: pr.perilous !== false, ang: this.ang, half: pr.kind === 'shock' ? Math.PI : 0.75, from: this, life: 4,
        });
      } else {
        const base = Math.atan2(p.y - hy, p.x - hx);
        for (let i = 0; i < n; i++) {
          const spread = (i - (n - 1) / 2) * (pr.spread || 0);
          let o;
          if (pr.grav) {
            // навесом: долететь до точки возле героя за заданное время
            const T = (pr.time || 0.9) + i * 0.15;
            const side = (i - (n - 1) / 2) * 55;
            const tx = p.x + Math.cos(base + Math.PI / 2) * side + p.vx * 0.3, ty = p.y + Math.sin(base + Math.PI / 2) * side + p.vy * 0.3;
            const z0 = 60;
            o = { vx: (tx - hx) / T, vy: (ty - hy) / T, z: z0, vz: (-z0 + 0.5 * pr.grav * T * T) / T, grav: pr.grav };
          } else {
            const a = base + spread;
            o = { vx: Math.cos(a) * pr.speed, vy: Math.sin(a) * pr.speed, z: pr.kind === 'wave' ? 40 : 55 };
          }
          w.spawnProjectile(Object.assign(o, {
            x: hx, y: hy, r: pr.r || 8, dmg: pr.dmg, kind: pr.kind, low: pr.low,
            perilous: pr.perilous, noParry: pr.noParry, noReflect: pr.noReflect, from: this, life: pr.life || 4,
            onGround: pr.onGround,
          }));
        }
      }
      w.emit('shoot', { x: this.x, y: this.y, kind: st.proj.kind });
    }
    if (st.area) {
      const a = st.area;
      const n = a.count || 1;
      const base = Math.atan2(p.y - this.y, p.x - this.x);
      for (let i = 0; i < n; i++) {
        let x, y;
        if (a.at === 'self') {
          const ang = (i / n) * Math.PI * 2;
          const rr = n > 1 ? (a.gap || 100) : 0;
          x = this.x + Math.cos(ang) * rr; y = this.y + Math.sin(ang) * rr;
        } else if (a.at === 'line') {
          const dd = (a.start || 90) + i * (a.gap || 90);
          x = this.x + Math.cos(this.ang) * dd; y = this.y + Math.sin(this.ang) * dd;
        } else {
          // вокруг героя: первая — на нём, остальные — кольцом
          const lead = a.lead ? 0.35 : 0;
          const cx = p.x + p.vx * lead, cy = p.y + p.vy * lead;
          if (i === 0) { x = cx; y = cy; } else {
            const ang = base + (i / Math.max(1, n - 1)) * Math.PI * 2;
            x = cx + Math.cos(ang) * (a.gap || 110); y = cy + Math.sin(ang) * (a.gap || 110);
          }
        }
        if (!w.inside(x, y, 20)) continue;
        w.spawnHazard({
          x, y, w: a.w || 90, h: a.h || 400, delay: (a.delay || 0.8) + i * (a.stagger || 0), active: a.active || 0.25,
          dmg: a.dmg, kind: a.kind || 'fire', perilous: a.perilous !== false, low: a.low, knock: a.knock,
        });
      }
    }
    if (st.roar) {
      const gap = this.gap();
      if (gap < st.roar.radius && p.state !== 'roll') {
        const a = this.angToPlayer();
        p.kx = Math.cos(a) * st.roar.push; p.ky = Math.sin(a) * st.roar.push;
        if (p.free()) { p.setState('hitstun'); p.stunDur = 0.45; }
        p.st = Math.max(0, p.st - (st.roar.st || 0));
        p.stDelayT = PL.stDelay;
      }
      w.emit('roar', { x: this.x, y: this.y });
    }
  }

  checkHit(st) {
    const p = this.world.player;
    if (!inSector(this.x, this.y, this.ang, this.r + st.reach, stepArc(st), p.x, p.y, p.r)) return;
    const zTop = st.low ? 40 : this.z + this.h * 1.05;
    if (p.z > zTop || p.z + p.hurtH() < this.z) return;
    this.hitDone = true;
    p.takeHit({
      dmg: st.dmg, perilous: st.perilous, low: st.low, noParry: st.noParry, knock: st.knock,
      x: this.x, y: this.y, kind: 'melee', enemy: this,
    });
  }

  onParried(src) {
    const st = this.step;
    const d = this.def;
    if (src.kind === 'proj' || src.kind === 'area') return;
    this.addPosture((st ? st.dmg : 15) * (d.boss ? 1.1 : 1.6) + 10);
    if (this.state === 'broken') return;
    const last = !this.move || this.stepI >= this.move.steps.length - 1;
    const back = this.ang + Math.PI;
    // лёгкие противники пошатываются после парирования последнего удара серии
    if (st && (d.flinch || st.parryStun) && last) {
      this.setState('parried');
      this.stunDur = d.boss ? 0.55 : 0.85;
      this.kx = Math.cos(back) * 120; this.ky = Math.sin(back) * 120;
    } else if (st && !st.armor && !d.boss && this.rng() < 0.4) {
      this.setState('parried');
      this.stunDur = 0.6;
    }
  }

  takeHit(h) {
    const w = this.world, p = w.player, d = this.def;
    if (!this.hittable()) return;
    this.lastHitT = w.t;
    const free = this.state === 'idle' || this.state === 'move';
    const fromAng = Math.atan2(h.y - this.y, h.x - this.x);
    const facingHit = Math.abs(angDiff(fromAng, this.ang)) < 1.3;
    if (free && facingHit && d.guard && !h.proj && this.rng() < d.guard) {
      if (h.heavy && !d.deflect) {
        this.addPosture(h.post * 1.2);
        if (this.state !== 'broken') {
          this.setState('stagger');
          this.stunDur = 0.55;
        }
        w.emit('guardBreak', { x: this.x, y: this.y, enemy: true });
        return;
      }
      this.addPosture(h.post * 0.5);
      const ex = this.x + Math.cos(fromAng) * this.r, ey = this.y + Math.sin(fromAng) * this.r;
      if (d.deflect) {
        p.deflected();
        w.emit('eparry', { x: ex, y: ey });
      } else {
        w.emit('eblock', { x: ex, y: ey });
      }
      if (d.riposte && this.state !== 'broken') {
        const m = this.moves.find((x) => x.id === d.riposte);
        if (m) { this.ang = fromAng; this.startMove(m); }
      }
      return;
    }
    let dmg = h.dmg, post = h.post;
    let crit = false;
    if (this.state === 'broken') {
      crit = true;
      dmg *= h.heavy ? 3.5 : 3;
      this.post = 0;
      w.stats.crits++;
    } else if (this.state === 'parried') {
      crit = true;
      dmg *= 1.6;
      post *= 1.5;
    }
    dmg *= d.dmgTakenMul || 1;
    this.hp -= dmg;
    w.hitstop = Math.max(w.hitstop, crit ? 0.12 : h.heavy ? 0.08 : 0.045);
    w.emit('ehurt', { x: this.x, y: this.y, dmg, crit, heavy: h.heavy, counter: h.counter, enemy: this, from: fromAng });
    if (this.hp <= 0) {
      this.hp = 0;
      this.setState('dead');
      w.emit('kill', { x: this.x, y: this.y, enemy: this, boss: d.boss });
      for (const o of w.enemies) {
        if (o !== this && o.state !== 'dead' && o.def.enrage) {
          const en = o.def.enrage;
          o.spd *= en.speed || 1;
          o.aggr = Math.min(1, o.aggr + (en.aggr || 0));
          o.aura = en.aura || o.aura;
          w.emit('phase', { x: o.x, y: o.y, enemy: o, msg: o.def.name + ' в ярости' });
        }
      }
      return;
    }
    const away = fromAng + Math.PI;
    if (crit && this.state === 'broken') {
      this.setState('stagger');
      this.stunDur = 0.7;
      this.kx = Math.cos(away) * 220; this.ky = Math.sin(away) * 220;
      this.checkPhase();
      return;
    }
    this.addPosture(post);
    if (this.checkPhase()) return;
    if (this.state === 'broken') return;
    const armored = d.armor || (this.state === 'attack' && this.step && this.step.armor);
    const canFlinch = d.flinch ? (this.state !== 'attack' || this.phase === 'wind' || h.heavy) : (h.heavy && !armored && this.state !== 'attack');
    if (!armored && canFlinch && this.state !== 'parried') {
      this.setState('stagger');
      this.stunDur = h.heavy ? 0.5 : 0.28;
      const kv = h.heavy ? 160 : 70;
      this.kx = Math.cos(away) * kv; this.ky = Math.sin(away) * kv;
    }
  }

  checkPhase() {
    const d = this.def;
    const ph = d.phases[this.bossPhase];
    if (ph && this.hp / this.maxHp <= ph.at) {
      this.setState('transition');
      this.post = 0;
      this.world.emit('phase', { x: this.x, y: this.y, enemy: this, msg: ph.msg });
      const p = this.world.player;
      if (this.gap() < 200 && p.state !== 'roll') {
        const a = this.angToPlayer();
        p.kx = Math.cos(a) * 420; p.ky = Math.sin(a) * 420;
        if (p.free()) { p.setState('hitstun'); p.stunDur = 0.5; }
      }
      return true;
    }
    return false;
  }

  applyPhase() {
    const ph = this.def.phases[this.bossPhase];
    if (!ph) return;
    this.bossPhase++;
    if (ph.speed) this.spd *= ph.speed;
    if (ph.aggr) this.aggr = Math.min(1, this.aggr + ph.aggr);
    if (ph.aura) this.aura = ph.aura;
    if (ph.moves) this.moves = this.moves.concat(ph.moves);
    if (ph.drop) this.moves = this.moves.filter((m) => !ph.drop.includes(m.id));
  }
}
