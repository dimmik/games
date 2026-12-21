// Симуляция боя: герой, противники, снаряды, зоны. Без DOM — её же гоняют тесты.
import { makeRng, clamp, easeOut } from './util.js';

export const PL = {
  maxHp: 100, maxSt: 100, stRegen: 55, stDelay: 0.55,
  speed: 250, blockSpeed: 105, healSpeed: 55,
  w: 34, h: 104,
  light: [
    { anim: 'l1', wind: 0.12, act: 0.08, rec: 0.26, dmg: 9, post: 7, reach: 96, lunge: 26, st: 12 },
    { anim: 'l2', wind: 0.11, act: 0.08, rec: 0.26, dmg: 9, post: 7, reach: 96, lunge: 26, st: 12 },
    { anim: 'l3', wind: 0.17, act: 0.09, rec: 0.36, dmg: 13, post: 11, reach: 108, lunge: 44, st: 15 },
  ],
  heavy: { anim: 'heavy', wind: 0.46, act: 0.1, rec: 0.44, dmg: 26, post: 24, reach: 112, lunge: 44, st: 28, heavy: true },
  roll: { dur: 0.5, dist: 210, iframes: 0.34, st: 20 },
  heal: { dur: 1.0, at: 0.55, amount: 45 },
  jump: { v: 660, st: 10 },
  gravity: 2100,
  parryLock: 0.28, // после промаха парирования — пауза, чтобы нельзя было долбить кнопку
  buffer: 0.18,
};

const GROUND_MARGIN = 50;

// ---------------------------------------------------------------- Мир
export class World {
  constructor({ enemies, settings, width = 1400, seed = 1, maxAttackers = 1 }) {
    this.settings = Object.assign({ parryWindow: 0.17, dodgeWindow: 0.15, damageTaken: 1, staminaCost: 1, flasks: 3 }, settings || {});
    this.width = width;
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
    this.player = new Player(this, width * 0.3);
    const n = enemies.length;
    this.enemies = enemies.map((d, i) => new Enemy(this, d, width * 0.66 + (i - (n - 1) / 2) * 140, i));
    this.stats = { parries: 0, perfectDodges: 0, blocks: 0, hitsTaken: 0, crits: 0, time: 0 };
  }

  emit(type, data = {}) {
    this.events.push(Object.assign({ type }, data));
  }

  living() {
    return this.enemies.filter((e) => e.state !== 'dead');
  }

  nearestEnemy(x) {
    let best = null, bd = Infinity;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const d = Math.abs(e.x - x);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  attackersNow() {
    let n = 0;
    for (const e of this.enemies) if (e.token) n++;
    return n;
  }

  clampX(x, w) {
    return clamp(x, GROUND_MARGIN + w / 2, this.width - GROUND_MARGIN - w / 2);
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
    const bodies = this.enemies.filter((e) => e.state !== 'dead' && !e.ghost && e.y < 40);
    for (const e of bodies) {
      if (p.state === 'roll' || p.y > 60) continue;
      const min = (e.w + p.w) / 2;
      const d = p.x - e.x;
      if (Math.abs(d) < min) {
        const push = min - Math.abs(d);
        const s = d === 0 ? -e.facing : Math.sign(d);
        // противник тяжелее — двигается в основном герой
        const share = e.state === 'attack' || e.def.scale > 1.3 ? 0.85 : 0.5;
        p.x = this.clampX(p.x + s * push * share, p.w);
        e.x = this.clampX(e.x - s * push * (1 - share), e.w);
        // если герой упёрся в стену — двигаем противника
        if (Math.abs(p.x - e.x) < min - 1) e.x = this.clampX(p.x - s * min, e.w);
      }
    }
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j];
        const min = (a.w + b.w) / 2 * 0.8;
        const d = b.x - a.x;
        if (Math.abs(d) < min) {
          const s = d === 0 ? 1 : Math.sign(d);
          const push = (min - Math.abs(d)) / 2;
          a.x = this.clampX(a.x - s * push, a.w);
          b.x = this.clampX(b.x + s * push, b.w);
        }
      }
    }
  }

  // ---------- Снаряды
  spawnProjectile(o) {
    this.projectiles.push(Object.assign({ vx: 0, vy: 0, grav: 0, r: 8, life: 4, owner: 'enemy', t: 0 }, o));
  }

  updateProjectiles(dt) {
    const p = this.player;
    for (const pr of this.projectiles) {
      pr.t += dt;
      pr.life -= dt;
      pr.vy -= pr.grav * dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (pr.low) pr.y = Math.max(pr.y, 0);
      if (pr.y < 0 && !pr.low) {
        pr.life = 0;
        if (pr.onGround) this.spawnHazard(Object.assign({ x: pr.x }, pr.onGround));
        else this.emit('fizzle', { x: pr.x, y: 0, kind: pr.kind });
      }
      if (pr.x < 10 || pr.x > this.width - 10) {
        pr.life = 0;
        this.emit('fizzle', { x: pr.x, y: pr.y, kind: pr.kind });
      }
      if (pr.life <= 0) continue;
      if (pr.owner === 'enemy') {
        if (Math.abs(pr.x - p.x) < p.w / 2 + pr.r && pr.y + pr.r > p.y && pr.y - pr.r < p.y + p.hurtH()) {
          const res = p.takeHit({
            dmg: pr.dmg, perilous: pr.perilous, low: pr.low, x: pr.x - pr.vx * 0.05, kind: 'proj',
            noParry: pr.noParry, enemy: pr.from, stMul: 0.8,
          });
          if (res === 'parry' && !pr.noReflect) {
            pr.owner = 'player';
            pr.vx = -pr.vx * 1.25;
            pr.vy = Math.abs(pr.vy) * 0.2;
            pr.grav = 0;
            pr.dmg *= 2.2;
            pr.life = 3;
            this.emit('reflect', { x: pr.x, y: pr.y });
          } else if (res !== 'dodge' && res !== 'perfect' && res !== 'jumped' && res !== 'immune') {
            pr.life = 0;
            if (pr.onGround && res === 'hit') this.spawnHazard(Object.assign({ x: pr.x }, pr.onGround));
          }
        }
      } else {
        for (const e of this.enemies) {
          if (!e.hittable()) continue;
          if (Math.abs(pr.x - e.x) < e.w / 2 + pr.r && pr.y > e.y && pr.y < e.y + e.h) {
            e.takeHit({ dmg: pr.dmg, post: pr.dmg * 1.4, heavy: true, x: pr.x - pr.vx * 0.05, proj: true });
            pr.life = 0;
            break;
          }
        }
      }
    }
    this.projectiles = this.projectiles.filter((pr) => pr.life > 0);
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
        this.emit('erupt', { x: hz.x, kind: hz.kind });
      }
      if (hz.fired && !hz.done && hz.t <= hz.delay + hz.active) {
        if (Math.abs(p.x - hz.x) < hz.w / 2 + p.w / 2 && p.y < hz.h) {
          const res = p.takeHit({ dmg: hz.dmg, perilous: hz.perilous, low: hz.low, x: hz.x, kind: 'area', knock: hz.knock });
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
    const consider = (t, parryable, perilous, src) => {
      if (t < 0) return;
      if (!best || t < best.t) best = { t, parryable, perilous, src };
    };
    for (const e of this.enemies) {
      if (e.state !== 'attack' || !e.step) continue;
      const st = e.step;
      if (st.proj || st.area || st.roar || !st.dmg) continue;
      if (e.hitDone) continue;
      const toward = (p.x - e.x) * e.facing > -20;
      if (!toward && !st.leap) continue;
      const gap = Math.abs(p.x - e.x) - (e.w + p.w) / 2;
      let tHit;
      if (e.phase === 'wind') tHit = (st.wind / e.spd) - e.phaseT;
      else if (e.phase === 'act') tHit = 0.01;
      else continue;
      const reach = st.leap ? st.reach + 400 : st.reach + (st.lunge || 0) + (st.dash || 0) + 30;
      if (gap > reach) continue;
      consider(tHit, !st.perilous && !st.noParry, !!st.perilous, e);
    }
    for (const pr of this.projectiles) {
      if (pr.owner !== 'enemy' || Math.abs(pr.vx) < 1) continue;
      const dx = p.x - pr.x;
      if (dx * pr.vx <= 0) continue;
      const t = (Math.abs(dx) - p.w / 2 - pr.r) / Math.abs(pr.vx);
      consider(Math.max(0.005, t), !pr.perilous && !pr.noParry, !!pr.perilous, pr);
    }
    for (const hz of this.hazards) {
      if (hz.fired) continue;
      if (Math.abs(p.x - hz.x) > hz.w / 2 + p.w / 2 + 40) continue;
      consider(hz.delay - hz.t, false, true, hz);
    }
    this.threat = best;
  }
}

// ---------------------------------------------------------------- Герой
export class Player {
  constructor(world, x) {
    this.world = world;
    this.x = x; this.y = 0; this.vy = 0; this.vx = 0;
    this.w = PL.w; this.h = PL.h;
    this.facing = 1;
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
    this.knockV = 0;
    this.moveX = 0;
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
  }

  take(k) {
    if (this.buf[k] > 0) {
      this.buf[k] = 0;
      return true;
    }
    return false;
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
    this.moveX = input.moveX || 0;
    if (Math.abs(this.moveX) < 0.25) this.moveX = 0;

    if (this.state === 'dead') {
      this.parryPress = false;
      return;
    }

    // выносливость
    if (this.stDelayT <= 0 && this.state !== 'roll' && this.state !== 'attack') {
      const mul = this.blocking ? 0.35 : 1;
      this.st = Math.min(this.maxSt, this.st + PL.stRegen * mul * dt);
    }

    const target = w.nearestEnemy(this.x);
    const faceTarget = () => {
      if (target) {
        if (Math.abs(target.x - this.x) > 4) this.facing = Math.sign(target.x - this.x);
      } else if (this.moveX) this.facing = Math.sign(this.moveX);
    };

    // парирование: нажатие LB
    if (this.parryPress) {
      this.parryPress = false;
      const ok = this.free() || this.state === 'block' || (this.state === 'attack' && this.phase === 'rec');
      if (ok && this.parryLock <= 0) {
        if (this.state === 'attack') this.setState('idle');
        this.parryT = w.settings.parryWindow;
        this.parryLock = w.settings.parryWindow + PL.parryLock;
        this.parryAge = 0;
        faceTarget();
        w.emit('parryTry', { x: this.x });
      }
    }

    switch (this.state) {
      case 'idle':
      case 'move': {
        faceTarget();
        this.blocking = !!(input.held && input.held.block) && this.y === 0;
        if (this.tryActions(input, target)) break;
        const sp = this.blocking ? PL.blockSpeed : PL.speed;
        this.vx = this.moveX * sp;
        this.x += this.vx * dt;
        this.state = this.moveX ? 'move' : 'idle';
        break;
      }
      case 'attack': this.updateAttack(dt, input, target); break;
      case 'roll': {
        const r = PL.roll;
        const k = clamp(this.t / r.dur, 0, 1);
        const v = (r.dist / r.dur) * 2 * (1 - k);
        this.x += this.rollDir * v * dt;
        if (this.t >= r.dur) {
          this.setState('idle');
          this.tryActions(input, target);
        } else if (this.t > r.dur * 0.75) {
          // поздняя отмена кувырка атакой
          if (this.buf.light > 0 || this.buf.heavy > 0) {
            this.setState('idle');
            faceTarget();
            this.tryActions(input, target);
          }
        }
        break;
      }
      case 'jump': {
        this.vy -= PL.gravity * dt;
        this.y += this.vy * dt;
        this.x += this.moveX * PL.speed * 0.85 * dt;
        if (this.y <= 0) {
          this.y = 0; this.vy = 0;
          this.setState('idle');
          w.emit('land', { x: this.x });
        }
        break;
      }
      case 'heal': {
        this.x += this.moveX * PL.healSpeed * dt;
        if (!this.healed && this.t >= PL.heal.at) {
          this.healed = true;
          this.hp = Math.min(this.maxHp, this.hp + PL.heal.amount);
          w.emit('healed', { x: this.x, y: this.h });
        }
        if (this.t >= PL.heal.dur) this.setState('idle');
        break;
      }
      case 'hitstun':
      case 'guardbreak':
      case 'knockdown': {
        const dur = this.state === 'hitstun' ? this.stunDur : this.state === 'guardbreak' ? 0.95 : 1.15;
        if (this.state === 'knockdown' && this.t < 0.2) this.y = Math.max(0, this.y);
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
    if (this.knockV) {
      this.x += this.knockV * dt;
      this.knockV *= Math.pow(0.02, dt);
      if (Math.abs(this.knockV) < 4) this.knockV = 0;
    }
    if (!this.free()) this.blocking = false;
    if (this.y > 0 && this.state !== 'jump' && this.state !== 'knockdown') {
      this.vy -= PL.gravity * dt;
      this.y = Math.max(0, this.y + this.vy * dt);
    }
    this.x = w.clampX(this.x, this.w);
  }

  tryActions(input, target) {
    const w = this.world;
    if (this.take('dodge') && this.canSpend()) {
      this.useSt(PL.roll.st);
      this.rollDir = this.moveX ? Math.sign(this.moveX) : -this.facing;
      this.perfectUsed = false;
      this.setState('roll');
      w.emit('roll', { x: this.x });
      return true;
    }
    if (this.take('heal')) {
      if (this.flasks > 0) {
        this.flasks--;
        this.healed = false;
        this.setState('heal');
        w.emit('drink', { x: this.x });
        return true;
      }
      w.emit('noFlask', { x: this.x });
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
    if (this.take('jump') && this.canSpend() && this.y === 0) {
      this.useSt(PL.jump.st);
      this.vy = PL.jump.v;
      this.y = 1;
      this.setState('jump');
      w.emit('jump', { x: this.x });
      return true;
    }
    return false;
  }

  startAttack(a) {
    this.useSt(a.st);
    this.atk = a;
    this.phase = 'wind';
    this.phaseT = 0;
    this.hitSet = new Set();
    this.setState('attack');
    this.world.emit('swing', { x: this.x, heavy: !!a.heavy });
  }

  updateAttack(dt, input, target) {
    const a = this.atk;
    this.phaseT += dt;
    if (this.phase === 'wind') {
      if (target && this.phaseT < a.wind * 0.6 && Math.abs(target.x - this.x) > 4) this.facing = Math.sign(target.x - this.x);
      if (this.phaseT >= a.wind) { this.phase = 'act'; this.phaseT = 0; }
    } else if (this.phase === 'act') {
      // рывок вперёд, но не дальше противника
      const gap = target ? Math.abs(target.x - this.x) - (target.w + this.w) / 2 : 999;
      if (gap > 6) this.x += this.facing * Math.min(gap - 4, (a.lunge / a.act) * dt);
      this.checkHits(a);
      if (this.phaseT >= a.act) { this.phase = 'rec'; this.phaseT = 0; }
    } else {
      // восстановление: можно продолжить серию или отменить кувырком
      if (this.buf.dodge > 0 && this.phaseT > a.rec * 0.25) {
        this.setState('idle');
        this.tryActions(input, target);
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
        this.tryActions(input, target);
      }
    }
  }

  checkHits(a) {
    const w = this.world;
    const x0 = this.x + this.facing * 4, x1 = this.x + this.facing * a.reach;
    const lo = Math.min(x0, x1), hi = Math.max(x0, x1);
    for (const e of w.enemies) {
      if (this.hitSet.has(e) || !e.hittable()) continue;
      if (e.x + e.w / 2 < lo || e.x - e.w / 2 > hi) continue;
      if (this.y + 70 < e.y || this.y > e.y + e.h) continue;
      this.hitSet.add(e);
      const counter = this.counterT > 0;
      if (counter) this.counterT = 0;
      e.takeHit({
        dmg: a.dmg * (counter ? 1.5 : 1),
        post: a.post * (counter ? 2 : 1),
        heavy: !!a.heavy,
        x: this.x,
        counter,
      });
    }
  }

  // Удар по герою. Возвращает, чем кончилось.
  takeHit(src) {
    const w = this.world;
    if (this.state === 'dead') return 'immune';
    const front = (src.x - this.x) * this.facing >= -12;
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
        w.emit('perfectDodge', { x: this.x, y: 50 });
        return 'perfect';
      }
      w.emit('dodge', { x: this.x });
      return 'dodge';
    }
    if (this.invulnT > 0 || (this.state === 'knockdown' && this.t < 0.9)) return 'immune';
    if (src.low && this.y > 34) {
      w.emit('jumpOver', { x: this.x });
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
      w.emit('parry', { x: this.x + this.facing * 30, y: 70, src: src.kind });
      return 'parry';
    }
    const isBlocking = (this.blocking || this.parryT > 0) && front && blockable && this.y === 0 &&
      (this.free() || this.parryT > 0);
    const dmg = src.dmg * w.settings.damageTaken;
    if (isBlocking) {
      const cost = src.dmg * 1.6 * (src.stMul || 1);
      this.st -= cost * w.settings.staminaCost;
      this.stDelayT = PL.stDelay;
      this.knockV = -this.facing * Math.min(260, 60 + src.dmg * 6);
      this.x += -this.facing * 10;
      w.stats.blocks++;
      if (this.st < 0) {
        this.st = 0;
        this.hp -= dmg * 0.5;
        this.setState('guardbreak');
        w.emit('guardBreak', { x: this.x, y: 60 });
        if (this.hp <= 0) this.die();
        return 'guardbreak';
      }
      this.state = 'idle';
      w.emit('block', { x: this.x + this.facing * 26, y: 66, dmg: src.dmg });
      return 'block';
    }
    // попадание
    this.hp -= dmg;
    this.lastHitT = w.t;
    w.stats.hitsTaken++;
    this.blocking = false;
    this.parryT = 0;
    w.hitstop = Math.max(w.hitstop, 0.06);
    w.emit('hurt', { x: this.x, y: 60, dmg, perilous: !!src.perilous });
    if (this.hp <= 0) {
      this.die();
      return 'hit';
    }
    const dir = src.x < this.x ? 1 : -1;
    if (src.knock || dmg >= 30) {
      this.setState('knockdown');
      this.knockV = dir * 300;
      this.vy = 260;
      this.y = Math.max(this.y, 1);
    } else {
      this.setState('hitstun');
      this.stunDur = 0.32 + Math.min(0.25, dmg / 120);
      this.knockV = dir * (90 + dmg * 5);
    }
    return 'hit';
  }

  die() {
    this.hp = 0;
    this.setState('dead');
    this.world.emit('playerDeath', { x: this.x });
  }

  // Противник отбил удар героя
  deflected() {
    this.setState('stagger');
    this.knockV = 0;
  }
}

// ---------------------------------------------------------------- Противник
const DEF_DEFAULTS = {
  scale: 1, hp: 100, post: 80, speed: 1, move: 120, prefDist: 40, aggr: 0.55, rest: [0.6, 1.4],
  flinch: true, guard: 0, deflect: false, evade: 0, armor: false, body: 'human', phases: [],
};

export function bodySize(def) {
  const s = def.scale || 1;
  if (def.body === 'beast') return { w: 96 * s, h: 72 * s };
  return { w: 38 * s * (def.bulk || 1), h: 104 * s };
}

export class Enemy {
  constructor(world, def, x, idx) {
    this.world = world;
    this.def = def = Object.assign({}, DEF_DEFAULTS, def);
    this.idx = idx;
    const sz = bodySize(def);
    this.w = sz.w; this.h = sz.h;
    this.x = world.clampX(x, this.w); this.y = 0; this.vy = 0;
    this.facing = -1;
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
    this.walkDir = 0;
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

  edgeGap() {
    const p = this.world.player;
    return Math.abs(p.x - this.x) - (this.w + p.w) / 2;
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
    this.world.emit('postureBreak', { x: this.x, y: this.h * 0.7 });
  }

  update(dt) {
    const w = this.world, p = w.player, d = this.def;
    this.t += dt;
    if (this.blinkT > 0) this.blinkT -= dt;
    for (const k in this.cds) this.cds[k] -= dt;
    if (this.state === 'dead') return;
    // равновесие восстанавливается, если на противника не давят
    if (this.postDelay > 0) this.postDelay -= dt;
    else if (this.state !== 'broken') this.post = Math.max(0, this.post - this.maxPost * (0.08 + 0.12 * this.hp / this.maxHp) * dt);

    // гравитация (прыжки, отбрасывание)
    if (this.y > 0 && !(this.state === 'attack' && this.step && this.step.leap && this.phase === 'wind') && !d.hover) {
      this.vy -= PL.gravity * dt;
      this.y = Math.max(0, this.y + this.vy * dt);
    }
    if (this.kx) {
      this.x += this.kx * dt;
      this.kx *= Math.pow(0.01, dt);
      if (Math.abs(this.kx) < 5) this.kx = 0;
    }

    const face = () => {
      if (Math.abs(p.x - this.x) > 6) this.facing = Math.sign(p.x - this.x);
    };

    switch (this.state) {
      case 'idle':
      case 'move':
        face();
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
        this.x += -this.facing * (170 / 0.38) * 2 * (1 - k) * dt;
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
    this.x = w.clampX(this.x, this.w);
  }

  think(dt) {
    const w = this.world, p = w.player, d = this.def;
    const gap = this.edgeGap();
    if (this.restT > 0) this.restT -= dt;
    this.thinkT -= dt;

    // увернуться от замаха героя
    if (d.evade && p.state === 'attack' && p.phase === 'wind' && gap < 120 && !this.evadeChecked) {
      this.evadeChecked = true;
      if (this.rng() < d.evade) {
        this.setState('evade');
        w.emit('evade', { x: this.x });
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
      const opts = usable.filter((m) => gap >= (m.min ?? -999) && gap <= (m.max ?? 9999));
      if (opts.length) {
        const m = this.world.rng.weighted(opts, (x) => x.w ?? 1);
        this.startMove(m);
        return;
      }
      // готов бить, но далеко — подойти; слишком близко для дальнобойного — отойти
      if (usable.some((m) => gap > (m.max ?? 9999))) approach = true;
    }

    // перемещение
    if (approach && !(d.kite && gap < d.prefDist - 25)) {
      this.walkDir = 1;
      this.thinkT = 0.15;
    } else if (this.thinkT <= 0) {
      this.thinkT = 0.25 + this.rng() * 0.4;
      const pref = d.prefDist;
      if (gap > pref + 25) this.walkDir = 1;
      else if (gap < pref - 25 && (d.kite || this.rng() < 0.3)) this.walkDir = -1;
      else this.walkDir = this.rng() < 0.25 ? (this.rng() < 0.5 ? 1 : -1) * 0.5 : 0;
      if (gap < 4 && this.walkDir > 0) this.walkDir = 0;
    }
    if (this.walkDir) {
      const v = d.move * this.spd * this.walkDir * (this.walkDir < 0 ? 0.7 : 1);
      this.x += this.facing * v * dt;
      if (this.state !== 'move') this.state = 'move';
    } else if (this.state === 'move') this.state = 'idle';
  }

  startMove(m) {
    this.move = m;
    this.stepI = -1;
    this.token = true;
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
    this.trail = [];
    const w = this.world, p = w.player;
    if (st.teleport) {
      const side = st.teleport === 'behind' ? (p.x > this.x ? 1 : -1) : st.teleport === 'far' ? (p.x > this.x ? -1 : 1) : -(p.x > this.x ? 1 : -1);
      const dist = st.teleport === 'far' ? 420 : (this.w + p.w) / 2 + 40;
      w.emit('blink', { x: this.x, y: this.h / 2 });
      let nx = p.x + side * dist;
      if (nx < 80 || nx > w.width - 80) nx = p.x - side * dist;
      this.x = w.clampX(nx, this.w);
      this.facing = Math.sign(p.x - this.x) || 1;
      this.blinkT = 0.25;
      w.emit('blink', { x: this.x, y: this.h / 2 });
    }
    if (st.leap) {
      this.leapFrom = this.x;
    }
    if (st.perilous) w.emit('peril', { x: this.x, y: this.h + 20, enemy: this });
    w.emit('windup', { x: this.x, enemy: this, step: st });
  }

  updateAttack(dt) {
    const w = this.world, p = w.player, st = this.step, d = this.def;
    this.phaseT += dt;
    const wind = st.wind / this.spd, act = st.act / this.spd, rec = st.rec / this.spd;
    if (this.phase === 'wind') {
      const k = this.phaseT / wind;
      if (k < (st.track ?? 0.7) && Math.abs(p.x - this.x) > 6) this.facing = Math.sign(p.x - this.x);
      if (st.step && k > 0.5) {
        // подшаг к герою во время замаха
        const gap = this.edgeGap();
        if (gap > st.reach * 0.6) this.x += this.facing * st.step * dt / (wind * 0.5);
      }
      if (st.leap) {
        const lk = clamp((k - 0.25) / 0.75, 0, 1);
        if (lk > 0) {
          if (lk < 0.6) this.leapTo = w.clampX(p.x - this.facing * (this.w / 2), this.w);
          const to = this.leapTo ?? p.x;
          this.x = this.leapFrom + (to - this.leapFrom) * easeOut(lk);
          this.y = Math.sin(lk * Math.PI) * (st.leap || 220);
          if (lk >= 1) this.y = 0;
        }
      }
      if (this.phaseT >= wind) {
        this.phase = 'act';
        this.phaseT = 0;
        this.y = st.leap ? 0 : this.y;
        this.onActStart(st);
      }
    } else if (this.phase === 'act') {
      if (st.lunge || st.dash) {
        const dist = (st.lunge || 0) + (st.dash || 0);
        const gap = this.edgeGap();
        const passThrough = st.dash && p.state === 'roll';
        if (gap > 4 || passThrough || st.dash) this.x += this.facing * (dist / act) * dt;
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
    w.emit('eswing', { x: this.x, heavy: st.dmg >= 25, perilous: !!st.perilous, enemy: this, anim: st.anim });
    if (st.leap) w.emit('slam', { x: this.x, big: this.def.scale > 1.2 });
    if (st.proj) {
      const pr = st.proj;
      const n = pr.count || 1;
      for (let i = 0; i < n; i++) {
        const hx = this.x + this.facing * (this.w / 2 + 10);
        const hy = pr.low ? 0 : this.h * (pr.hy ?? 0.62);
        const tx = p.x, ty = pr.low ? 0 : 50;
        let vx, vy;
        if (pr.grav) {
          // навесом: долететь до героя за заданное время
          const T = (pr.time || 0.9) + i * 0.18;
          const dx = (tx - hx) + (i - (n - 1) / 2) * 60;
          vx = dx / T;
          vy = (ty - hy + 0.5 * pr.grav * T * T) / T;
        } else {
          const dx = tx - hx, dy = ty - hy;
          const len = Math.hypot(dx, dy) || 1;
          const spread = (i - (n - 1) / 2) * (pr.spread || 0);
          const ang = Math.atan2(dy, dx) + spread;
          vx = Math.cos(ang) * pr.speed;
          vy = pr.aim === false ? 0 : Math.sin(ang) * pr.speed;
          if (pr.aim === false) vx = Math.sign(dx) * pr.speed;
          void len;
        }
        w.spawnProjectile({
          x: hx, y: hy, vx, vy, grav: pr.grav || 0, r: pr.r || 8, dmg: pr.dmg, kind: pr.kind, low: pr.low,
          perilous: pr.perilous, noParry: pr.noParry, noReflect: pr.noReflect, from: this, life: pr.life || 4,
          onGround: pr.onGround, delayT: i * 0.12,
        });
      }
      w.emit('shoot', { x: this.x, kind: st.proj.kind });
    }
    if (st.area) {
      const a = st.area;
      const n = a.count || 1;
      for (let i = 0; i < n; i++) {
        let x;
        if (a.at === 'self') x = this.x + (i - (n - 1) / 2) * (a.gap || 100);
        else if (a.at === 'line') x = this.x + this.facing * (a.start || 90) + this.facing * i * (a.gap || 90);
        else x = p.x + (i - (n - 1) / 2) * (a.gap || 110) + (a.lead ? p.vx * 0.3 : 0);
        if (x < 60 || x > w.width - 60) continue;
        w.spawnHazard({
          x, w: a.w || 90, h: a.h || 400, delay: (a.delay || 0.8) + i * (a.stagger || 0), active: a.active || 0.25,
          dmg: a.dmg, kind: a.kind || 'fire', perilous: a.perilous !== false, low: a.low, knock: a.knock,
        });
      }
    }
    if (st.roar) {
      const gap = this.edgeGap();
      if (gap < st.roar.radius && p.state !== 'roll') {
        p.knockV = Math.sign(p.x - this.x) * st.roar.push;
        if (p.free()) { p.setState('hitstun'); p.stunDur = 0.45; }
        p.st = Math.max(0, p.st - (st.roar.st || 0));
        p.stDelayT = PL.stDelay;
      }
      w.emit('roar', { x: this.x, y: this.h * 0.8 });
    }
  }

  checkHit(st) {
    const p = this.world.player;
    let lo, hi;
    if (st.leap || st.around) {
      lo = this.x - this.w / 2 - st.reach;
      hi = this.x + this.w / 2 + st.reach;
    } else {
      const x0 = this.x + this.facing * (this.w / 2 - 14);
      const x1 = this.x + this.facing * (this.w / 2 + st.reach);
      lo = Math.min(x0, x1); hi = Math.max(x0, x1);
    }
    if (p.x + p.w / 2 < lo || p.x - p.w / 2 > hi) return;
    const yTop = st.low ? 40 : this.y + this.h * 1.05;
    if (p.y > yTop || p.y + p.hurtH() < this.y) return;
    this.hitDone = true;
    const res = p.takeHit({
      dmg: st.dmg, perilous: st.perilous, low: st.low, noParry: st.noParry, knock: st.knock,
      x: this.x, kind: 'melee', enemy: this,
    });
    if (res === 'block' || res === 'guardbreak') {
      // отдача при блоке
      if (st.dash) this.x -= this.facing * 20;
    }
  }

  onParried(src) {
    const w = this.world;
    const st = this.step;
    const d = this.def;
    if (src.kind === 'proj' || src.kind === 'area') return;
    this.addPosture((st ? st.dmg : 15) * (d.boss ? 1.1 : 1.6) + 10);
    if (this.state === 'broken') return;
    const last = !this.move || this.stepI >= this.move.steps.length - 1;
    // лёгкие противники пошатываются после парирования последнего удара серии
    if (st && (d.flinch || st.parryStun) && last) {
      this.setState('parried');
      this.stunDur = d.boss ? 0.55 : 0.85;
      this.kx = -this.facing * 120;
    } else if (st && !st.armor && !d.boss && this.rng() < 0.4) {
      this.setState('parried');
      this.stunDur = 0.6;
    }
  }

  takeHit(h) {
    const w = this.world, p = w.player, d = this.def;
    if (!this.hittable()) return;
    this.lastHitT = w.t;
    // защита: блок или отбив
    const free = this.state === 'idle' || this.state === 'move';
    const facingHit = (h.x - this.x) * this.facing > 0;
    if (free && facingHit && d.guard && !h.proj && this.rng() < d.guard) {
      if (h.heavy && !d.deflect) {
        this.addPosture(h.post * 1.2);
        if (this.state !== 'broken') {
          this.setState('stagger');
          this.stunDur = 0.55;
        }
        w.emit('guardBreak', { x: this.x - this.facing * 0, y: this.h * 0.6, enemy: true });
        return;
      }
      this.addPosture(h.post * 0.5);
      if (d.deflect) {
        p.deflected();
        w.emit('eparry', { x: this.x + this.facing * this.w / 2, y: this.h * 0.65 });
      } else {
        w.emit('eblock', { x: this.x + this.facing * this.w / 2, y: this.h * 0.65 });
      }
      // ответный выпад
      if (d.riposte && this.state !== 'broken') {
        const m = this.moves.find((x) => x.id === d.riposte);
        if (m) this.startMove(m);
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
    w.emit('ehurt', { x: this.x, y: this.h * 0.6, dmg, crit, heavy: h.heavy, counter: h.counter, enemy: this });
    if (this.hp <= 0) {
      this.hp = 0;
      this.setState('dead');
      w.emit('kill', { x: this.x, y: this.h / 2, enemy: this, boss: d.boss });
      for (const o of w.enemies) {
        if (o !== this && o.state !== 'dead' && o.def.enrage) {
          const en = o.def.enrage;
          o.spd *= en.speed || 1;
          o.aggr = Math.min(1, o.aggr + (en.aggr || 0));
          o.aura = en.aura || o.aura;
          w.emit('phase', { x: o.x, y: o.h, enemy: o, msg: o.def.name + ' в ярости' });
        }
      }
      return;
    }
    if (crit && this.state === 'broken') {
      this.setState('stagger');
      this.stunDur = 0.7;
      this.kx = -this.facing * 220;
      this.checkPhase();
      return;
    }
    this.addPosture(post);
    if (this.checkPhase()) return;
    if (this.state === 'broken') return;
    // вздрагивание лёгких противников, прерывание тяжёлой атакой
    const armored = d.armor || (this.state === 'attack' && this.step && this.step.armor);
    const canFlinch = d.flinch ? (this.state !== 'attack' || this.phase === 'wind' || h.heavy) : (h.heavy && !armored && this.state !== 'attack');
    if (!armored && canFlinch && this.state !== 'parried') {
      this.setState('stagger');
      this.stunDur = h.heavy ? 0.5 : 0.28;
      this.kx = -this.facing * (h.heavy ? 160 : 70);
    }
  }

  checkPhase() {
    const d = this.def;
    const ph = d.phases[this.bossPhase];
    if (ph && this.hp / this.maxHp <= ph.at) {
      this.setState('transition');
      this.post = 0;
      this.world.emit('phase', { x: this.x, y: this.h, enemy: this, msg: ph.msg });
      const p = this.world.player;
      if (Math.abs(p.x - this.x) < 220 && p.state !== 'roll') {
        p.knockV = Math.sign(p.x - this.x) * 420;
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
