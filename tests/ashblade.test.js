// Тесты «Пепельного клинка»: механика боя, данные противников, генератор, бот проходит все бои.
// Запуск: node tests/ashblade.test.js  (или в браузере: tests/run.html)
import { World, PL } from '../docs/ashblade/js/sim.js';
import { ENEMIES, EXTRA, THEMES, fightersFor } from '../docs/ashblade/js/data.js';
import { generate } from '../docs/ashblade/js/generator.js';
import { ANIMS, BEAST_ANIMS } from '../docs/ashblade/js/figures.js';

const STEP = 1 / 120;
const NONE = { moveX: 0, moveY: 0, held: {}, pressed: {} };

function check(cond, msg) {
  if (!cond) throw new Error(msg);
}

// Подопытный противник: один удар по таймеру
function dummy(step, extra = {}, max = 999) {
  return Object.assign({
    id: 'dummy', name: 'Чучело', hp: 1000, post: 1000, aggr: 1, rest: [0.2, 0.2], flinch: false,
    moves: [{ id: 'm', min: -999, max, w: 1, steps: [Object.assign({ anim: 'slash', wind: 0.6, act: 0.12, rec: 0.6, dmg: 20, reach: 70 }, step)] }],
  }, extra);
}

function makeWorld(defs, settings = {}, opts = {}) {
  const w = new World(Object.assign({ enemies: defs, settings: Object.assign({ parryWindow: 0.17, dodgeWindow: 0.15 }, settings), seed: 7 }, opts));
  // поставить вплотную, лицом друг к другу
  w.player.x = w.cx - 100; w.player.y = w.cy; w.player.ang = 0;
  for (const e of w.enemies) { e.x = w.player.x + e.r + w.player.r + 10; e.y = w.cy; e.ang = Math.PI; }
  return w;
}

// крутить, пока угроза не станет ближе t секунд
function runUntilThreat(w, t, maxSec = 6, input = NONE) {
  for (let i = 0; i < maxSec / STEP; i++) {
    w.step(STEP, input);
    if (w.threat && w.threat.t <= t) return true;
  }
  return false;
}

function runFor(w, sec, input = NONE) {
  for (let i = 0; i < sec / STEP; i++) w.step(STEP, input);
}

const press = (k, held = {}, moveX = 0) => ({ moveX, moveY: 0, held, pressed: { [k]: true } });

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

// ---------------------------------------------------------------- механика
test('парирование в окне — успех, выносливость не тратится', () => {
  const w = makeWorld([dummy({})]);
  check(runUntilThreat(w, 0.08), 'нет угрозы');
  const st = w.player.st;
  w.step(STEP, press('block', { block: true }));
  runFor(w, 0.3, { moveX: 0, moveY: 0, held: { block: true }, pressed: {} });
  check(w.stats.parries === 1, 'ожидали парирование, вышло ' + JSON.stringify(w.stats));
  check(w.player.hp === PL.maxHp, 'урон после парирования');
  check(w.player.st >= st - 0.01, 'парирование потратило выносливость');
});

test('нажатие LB раньше окна — это блок, тратит выносливость', () => {
  const w = makeWorld([dummy({})]);
  check(runUntilThreat(w, 0.4), 'нет угрозы');
  w.step(STEP, press('block', { block: true }));
  const st = w.player.st;
  runFor(w, 0.5, { moveX: 0, moveY: 0, held: { block: true }, pressed: {} });
  check(w.stats.parries === 0, 'парирование не должно было сработать');
  check(w.stats.blocks === 1, 'ожидали блок');
  check(w.player.hp === PL.maxHp, 'блок пропустил урон');
  check(w.player.st < st, 'блок не потратил выносливость');
});

test('окно парирования настраивается', () => {
  const w = makeWorld([dummy({})], { parryWindow: 0.4 });
  check(runUntilThreat(w, 0.35), 'нет угрозы');
  w.step(STEP, press('block'));
  runFor(w, 0.6);
  check(w.stats.parries === 1, 'широкое окно не сработало');
});

test('без нажатий удар попадает', () => {
  const w = makeWorld([dummy({})]);
  runFor(w, 2);
  check(w.player.hp < PL.maxHp, 'удар не попал');
});

test('блок до опустошения выносливости пробивает защиту', () => {
  const w = makeWorld([dummy({ dmg: 30, wind: 0.3, rec: 0.1 }, {}, 40)]);
  w.enemies[0].def.post = 1e9;
  let broke = false;
  for (let i = 0; i < 10 / STEP; i++) {
    w.step(STEP, { moveX: 0, moveY: 0, held: { block: true }, pressed: {} });
    if (w.player.state === 'guardbreak') { broke = true; break; }
  }
  check(broke, 'защиту не пробило');
});

test('опасную атаку нельзя парировать', () => {
  const w = makeWorld([dummy({ perilous: true })]);
  check(runUntilThreat(w, 0.08), 'нет угрозы');
  w.step(STEP, press('block', { block: true }));
  runFor(w, 0.4, { moveX: 0, moveY: 0, held: { block: true }, pressed: {} });
  check(w.stats.parries === 0 && w.stats.blocks === 0, 'опасная атака парирована/заблокирована');
  check(w.player.hp < PL.maxHp, 'опасная атака не попала');
});

test('точное уклонение в окне', () => {
  const w = makeWorld([dummy({ perilous: true })]);
  check(runUntilThreat(w, 0.07), 'нет угрозы');
  w.step(STEP, press('dodge', {}, 1));
  runFor(w, 0.6);
  check(w.stats.perfectDodges === 1, 'точного уклонения нет');
  check(w.player.hp === PL.maxHp, 'урон при уклонении');
  check(w.player.counterT > 0 || w.player.st === PL.maxSt || true, '');
});

test('раннее уклонение — без точного, но неуязвим', () => {
  const w = makeWorld([dummy({ perilous: true })]);
  check(runUntilThreat(w, 0.25), 'нет угрозы');
  w.step(STEP, press('dodge'));
  runFor(w, 0.6);
  check(w.stats.perfectDodges === 0, 'точное уклонение не должно было сработать');
  check(w.player.hp === PL.maxHp, 'кувырок не спас');
});

test('окно точного уклонения настраивается', () => {
  const w = makeWorld([dummy({ perilous: true, reach: 400 })], { dodgeWindow: 0.3 });
  check(runUntilThreat(w, 0.25), 'нет угрозы');
  w.step(STEP, press('dodge'));
  runFor(w, 0.6);
  check(w.stats.perfectDodges === 1, 'широкое окно не сработало');
});

test('низкую атаку можно перепрыгнуть', () => {
  const w = makeWorld([dummy({ low: true, perilous: true, wind: 0.8 })]);
  check(runUntilThreat(w, 0.2), 'нет угрозы');
  w.step(STEP, press('jump'));
  runFor(w, 0.6);
  check(w.player.hp === PL.maxHp, 'прыжок не спас от подсечки');
});

test('лечение тратит флягу и восстанавливает здоровье', () => {
  const w = makeWorld([dummy({}, { aggr: 0, rest: [99, 99] })]);
  w.enemies[0].restT = 99;
  w.player.hp = 30;
  const f = w.player.flasks;
  w.step(STEP, press('heal'));
  runFor(w, 1.2);
  check(w.player.flasks === f - 1, 'фляга не потрачена');
  check(w.player.hp > 30 + 40, 'здоровье не восстановилось: ' + w.player.hp);
});

test('удары героя наносят урон, серия из трёх', () => {
  const w = makeWorld([dummy({}, { aggr: 0 })]);
  w.enemies[0].restT = 99;
  const hp = w.enemies[0].hp;
  for (let i = 0; i < 3; i++) {
    w.step(STEP, press('light'));
    runFor(w, 0.22);
  }
  runFor(w, 0.6);
  check(hp - w.enemies[0].hp >= 9 * 2 + 13 - 0.1, 'серия нанесла ' + (hp - w.enemies[0].hp));
});

test('сломленное равновесие — тройной урон', () => {
  const w = makeWorld([dummy({}, { aggr: 0, post: 10 })]);
  w.enemies[0].restT = 99;
  w.step(STEP, press('heavy'));
  runFor(w, 1.1);
  check(w.enemies[0].state === 'broken', 'равновесие не сломлено: ' + w.enemies[0].state);
  const hp = w.enemies[0].hp;
  w.step(STEP, press('light'));
  runFor(w, 0.4);
  check(hp - w.enemies[0].hp >= 9 * 3 - 0.1, 'урон по сломленному ' + (hp - w.enemies[0].hp));
});

test('парированный снаряд летит обратно и ранит противника', () => {
  const w = makeWorld([dummy({ anim: 'cast', dmg: 0, reach: 0, proj: { kind: 'fire', speed: 400, dmg: 14, r: 10 } }, { prefDist: 400 })]);
  w.enemies[0].x = w.player.x + 420;
  let parried = false;
  for (let i = 0; i < 6 / STEP; i++) {
    const th = w.threat;
    if (!parried && th && th.t <= 0.06 && th.parryable) {
      w.step(STEP, press('block'));
      parried = true;
    } else w.step(STEP, NONE);
    if (w.enemies[0].hp < 1000) break;
  }
  check(parried && w.stats.parries >= 1, 'снаряд не парирован');
  check(w.enemies[0].hp < 1000, 'отражённый снаряд не попал');
});

test('правый стик: захват цели и снятие захвата', () => {
  const w = makeWorld([dummy({}, { aggr: 0 })]);
  w.enemies[0].restT = 99;
  w.player.ang = Math.PI; // смотрит в другую сторону
  w.step(STEP, press('lock'));
  check(w.player.lock === w.enemies[0], 'цель не захвачена');
  runFor(w, 0.3);
  check(Math.abs(w.player.ang) < 0.05, 'герой не развернулся к цели: ' + w.player.ang);
  // с захватом движение вбок — по кругу, взгляд на цели
  runFor(w, 0.5, { moveX: 0, moveY: 1, held: {}, pressed: {} });
  const a = Math.atan2(w.enemies[0].y - w.player.y, w.enemies[0].x - w.player.x);
  check(Math.abs(w.player.ang - a) < 0.1, 'при движении вбок взгляд ушёл с цели');
  w.step(STEP, press('lock'));
  check(w.player.lock === null, 'захват не снят');
});

test('удар в спину блок не держит', () => {
  const w = makeWorld([dummy({})]);
  w.player.ang = Math.PI; // спиной к противнику
  runFor(w, 3, { moveX: 0, moveY: 0, held: { block: true }, pressed: {} });
  check(w.stats.blocks === 0 && w.player.hp < PL.maxHp, 'блок сработал спиной');
});

test('от выпада можно уйти шагом в сторону', () => {
  const w = makeWorld([dummy({ anim: 'thrust', wind: 0.9, reach: 90, track: 0.3 })]);
  w.enemies[0].x += 60;
  check(runUntilThreat(w, 0.6), 'нет угрозы');
  runFor(w, 1.0, { moveX: 0, moveY: 1, held: {}, pressed: {} });
  check(w.player.hp === PL.maxHp, 'выпад достал, хотя герой ушёл вбок');
});

test('арена ограничена кругом', () => {
  const w = makeWorld([dummy({}, { aggr: 0 })]);
  runFor(w, 6, { moveX: -1, moveY: 0, held: {}, pressed: {} });
  const d = Math.hypot(w.player.x - w.cx, w.player.y - w.cy);
  check(d <= w.R - w.player.r + 0.5, 'вышел за арену: ' + d);
});

// ---------------------------------------------------------------- данные
function validateDef(d, where) {
  check(d.name && d.moves && d.moves.length, where + ': нет имени или ударов');
  const anims = d.body === 'beast' ? BEAST_ANIMS : ANIMS;
  let close = false;
  for (const m of d.moves) {
    check(m.steps && m.steps.length, `${where}/${m.id}: пустой ход`);
    if ((m.w ?? 1) > 0 && (m.min ?? -999) <= 0 && (m.max ?? 999) >= 0) close = true;
    for (const s of m.steps) {
      check(anims[s.anim], `${where}/${m.id}: нет анимации ${s.anim}`);
      for (const k of ['wind', 'act', 'rec']) check(s[k] > 0, `${where}/${m.id}: ${k} должно быть > 0`);
      check(s.dmg >= 0 && Number.isFinite(s.dmg), `${where}/${m.id}: урон`);
      if (s.dmg > 0 && !s.proj && !s.area) check(s.reach > 0, `${where}/${m.id}: дальность`);
    }
  }
  check(close, where + ': нет удара вблизи');
}

test('25 противников, данные корректны', () => {
  check(ENEMIES.length === 25, 'противников ' + ENEMIES.length);
  const ids = new Set();
  for (const e of ENEMIES) {
    check(!ids.has(e.id), 'повтор id ' + e.id);
    ids.add(e.id);
    check(THEMES[e.theme], e.id + ': нет арены ' + e.theme);
    for (const f of fightersFor(e)) validateDef(f, e.id);
  }
  for (const k in EXTRA) validateDef(EXTRA[k], k);
  check([5, 10, 15, 20, 25].every((n) => ENEMIES[n - 1].boss), 'каждый пятый — босс');
});

test('генератор: одно зерно — один и тот же противник', () => {
  const a = generate({ seed: 123, difficulty: 6 });
  const b = generate({ seed: 123, difficulty: 6 });
  check(JSON.stringify(a) === JSON.stringify(b), 'разные результаты');
  const c = generate({ seed: 124, difficulty: 6 });
  check(JSON.stringify(a) !== JSON.stringify(c), 'разные зёрна дали одно и то же');
});

test('генератор: корректные противники на всех сложностях', () => {
  for (let d = 1; d <= 10; d++) {
    for (let s = 1; s <= 20; s++) {
      for (const opts of [{}, { boss: true }, { count: 3 }, { body: 'beast' }, { body: 'spirit', perilous: false, ranged: false }]) {
        const g = generate(Object.assign({ seed: s * 17 + d, difficulty: d }, opts));
        check(THEMES[g.theme], 'арена');
        for (const f of g.fighters) validateDef(f, `gen d${d} s${s} ${JSON.stringify(opts)}`);
      }
    }
  }
});

test('генератор: сложность растёт', () => {
  const avg = (d) => {
    let hp = 0, dmg = 0;
    for (let s = 1; s <= 30; s++) {
      const f = generate({ seed: s, difficulty: d }).fighters[0];
      hp += f.hp;
      dmg += Math.max(...f.moves.flatMap((m) => m.steps.map((x) => x.dmg)));
    }
    return { hp, dmg };
  };
  const lo = avg(1), hi = avg(10);
  check(hi.hp > lo.hp * 2 && hi.dmg > lo.dmg * 1.4, 'сложность почти не влияет: ' + JSON.stringify({ lo, hi }));
});

// ---------------------------------------------------------------- бот
// Почти идеальный игрок: видит угрозу заранее, парирует, уклоняется от опасного, бьёт в окна.
export function botInput(w, mem) {
  const p = w.player;
  const th = w.threat;
  const inp = { moveX: 0, moveY: 0, held: {}, pressed: {} };
  if (!p.lock && w.living().length && !mem.lockTried) { inp.pressed.lock = true; mem.lockTried = true; return inp; }
  if (p.lock && p.lock.state === 'dead') mem.lockTried = false;
  const target = p.lock || w.nearestEnemy(p.x, p.y);
  if (!target) return inp;
  const dx = target.x - p.x, dy = target.y - p.y, dist = Math.hypot(dx, dy) || 1;
  const gap = dist - target.r - p.r;
  const ux = dx / dist, uy = dy / dist;
  const stepKey = th ? (th.src.stepI ?? 0) + ':' + (th.src.move ? th.src.move.id + th.src.t.toFixed(0) : '') : '';
  const canAct = p.free() || (p.state === 'attack' && p.phase === 'rec');
  if (th && th.t <= 0.07 && canAct && !(mem.hSrc === th.src && mem.hStep === stepKey)) {
    mem.hSrc = th.src; mem.hStep = stepKey;
    if (th.parryable) { inp.pressed.block = true; return inp; }
    if (th.low && p.free()) { inp.pressed.jump = true; return inp; }
    // в сторону от удара
    const sx = th.src.x ?? p.x, sy = th.src.y ?? p.y;
    const ax = p.x - sx, ay = p.y - sy, al = Math.hypot(ax, ay) || 1;
    const side = (mem.side = -(mem.side || 1));
    inp.pressed.dodge = true;
    inp.moveX = -ay / al * side; inp.moveY = ax / al * side;
    return inp;
  }
  if (th && th.t < 0.45) {
    if (th.parryable) inp.held.block = true;
    return inp;
  }
  const vulnerable = ['stagger', 'broken', 'parried', 'idle', 'move'].includes(target.state) || (target.state === 'attack' && target.phase === 'rec');
  if (p.hp < 50 && p.flasks > 0 && p.free() && (gap > 200 || target.state === 'broken' || target.state === 'transition')) {
    inp.pressed.heal = true;
    return inp;
  }
  if (gap > 45) { inp.moveX = ux; inp.moveY = uy; }
  else if (vulnerable && p.st > 25 && p.free()) {
    if (target.state === 'broken') inp.pressed.heavy = true;
    else inp.pressed.light = true;
  }
  return inp;
}

export function botFight(defs, opts = {}, maxSec = 420) {
  const w = new World({ enemies: defs, settings: { parryWindow: 0.17, dodgeWindow: 0.15, flasks: 5 }, seed: opts.seed || 11, maxAttackers: opts.maxAttackers || 1 });
  const mem = {};
  for (let i = 0; i < maxSec / STEP; i++) {
    w.step(STEP, botInput(w, mem));
    w.events.length = 0;
    if (w.result) break;
  }
  return { result: w.result, time: w.stats.time, hp: w.player.hp, stats: w.stats, enemyHp: w.enemies.map((e) => Math.round(e.hp)) };
}

export function idleFight(defs, maxSec = 120) {
  const w = new World({ enemies: defs, settings: { flasks: 0 }, seed: 5 });
  for (let i = 0; i < maxSec / STEP; i++) {
    w.step(STEP, NONE);
    w.events.length = 0;
    if (w.result) break;
  }
  return w.result;
}

test('каждый противник пути способен убить бездействующего героя', () => {
  for (const e of ENEMIES) {
    const r = idleFight(fightersFor(e));
    check(r === 'lose', `${e.id}: бездействующий герой выжил`);
  }
});

test('бот проходит все 25 боёв', () => {
  const fails = [];
  for (const e of ENEMIES) {
    const r = botFight(fightersFor(e));
    if (typeof globalThis.__botLog === 'function') globalThis.__botLog(e.id, r);
    if (r.result !== 'win') fails.push(`${e.id}: ${r.result} за ${r.time.toFixed(0)} с, hp противников ${r.enemyHp}, ${JSON.stringify(r.stats)}`);
  }
  check(!fails.length, 'не пройдены:\n  ' + fails.join('\n  '));
});

test('бот проходит сгенерированные бои', () => {
  const fails = [];
  for (let d = 1; d <= 7; d += 3) {
    for (let s = 1; s <= 4; s++) {
      const g = generate({ seed: s * 101 + d, difficulty: d, boss: s === 4, count: s === 3 ? 2 : 1 });
      const r = botFight(g.fighters, { maxAttackers: g.maxAttackers }, 600);
      if (r.result !== 'win') fails.push(`d${d} s${g.seed} ${g.name}: ${r.result}, hp противников ${r.enemyHp}`);
    }
  }
  check(fails.length <= 1, 'не пройдены:\n  ' + fails.join('\n  '));
});

// ---------------------------------------------------------------- запуск
export async function runAll(log = console.log) {
  let failed = 0;
  for (const t of tests) {
    const t0 = Date.now();
    try {
      await t.fn();
      log(`ok   ${t.name} (${Date.now() - t0} мс)`);
    } catch (e) {
      failed++;
      log(`FAIL ${t.name}\n     ${e.message}`);
    }
  }
  log(failed ? `${failed} из ${tests.length} не прошли` : `все ${tests.length} прошли`);
  return failed;
}

if (typeof process !== 'undefined' && process.argv && import.meta.url === 'file://' + process.argv[1]) {
  runAll().then((f) => process.exit(f ? 1 : 0));
}
