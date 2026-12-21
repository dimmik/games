// Генератор противников: по зерну и настройкам собирает бойцов, их удары и вид.
import { makeRng, clamp, lerp } from './util.js';
import { THEMES } from './data.js';

export const GEN_DEFAULTS = {
  difficulty: 4,      // 1..10
  count: 1,           // сколько противников сразу
  boss: false,        // фазы, больше здоровья
  body: 'any',        // any | human | beast | spirit
  perilous: true,     // опасные (неблокируемые) атаки
  ranged: true,       // снаряды и зоны
  seed: 0,            // 0 — случайное
};

const ADJ = [
  ['Пепельный', 'Пепельная'], ['Ржавый', 'Ржавая'], ['Безмолвный', 'Безмолвная'], ['Проклятый', 'Проклятая'],
  ['Слепой', 'Слепая'], ['Костяной', 'Костяная'], ['Багровый', 'Багровая'], ['Забытый', 'Забытая'],
  ['Бледный', 'Бледная'], ['Хромой', 'Хромая'], ['Голодный', 'Голодная'], ['Чёрный', 'Чёрная'],
  ['Пустой', 'Пустая'], ['Истлевший', 'Истлевшая'], ['Седой', 'Седая'], ['Шипастый', 'Шипастая'],
];
const NOUNS = {
  human: [['страж', 0], ['рыцарь', 0], ['паломник', 0], ['наёмник', 0], ['палач', 0], ['отшельник', 0], ['мечник', 0], ['ловчий', 0],
    ['жрица', 1], ['охотница', 1], ['вдова', 1], ['мечница', 1], ['странница', 1]],
  beast: [['зверь', 0], ['волк', 0], ['вепрь', 0], ['пёс', 0], ['медведь', 0], ['рысь', 1], ['гиена', 1]],
  spirit: [['призрак', 0], ['дух', 0], ['морок', 0], ['тень', 1], ['ведьма', 1]],
};
const PERSONAL = [['Ворн', 'Ильма'], ['Кассар', 'Тирра'], ['Орхен', 'Мирель'], ['Гальд', 'Сейна'], ['Брам', 'Ольва'], ['Тейр', 'Ирса']];

const PALETTES = [
  { armor: '#5a5a62', cloth: '#5a2020', trim: '#c0a060' },
  { armor: '#3a4a3a', cloth: '#2a3a2a', trim: '#a0c060' },
  { armor: '#4a3a5a', cloth: '#2a1a3a', trim: '#b090ff' },
  { armor: '#6a5a4a', cloth: '#4a3020', trim: '#e0a040' },
  { armor: '#3a4a5a', cloth: '#1a2a4a', trim: '#80c0ff' },
  { armor: '#2a2a2e', cloth: '#4a1010', trim: '#ff5040' },
  { armor: '#7a7a80', cloth: '#30303a', trim: '#e0e0e0' },
];
const SKINS = ['#b39a86', '#a08070', '#c0a090', '#8a7060', '#7a8a6a', '#d0d0d8', '#9aa0b0'];
const EYES = ['#ffcf8a', '#ff6040', '#a0ff60', '#80d0ff', '#e080ff', '#ffffff'];
const HELMS = ['hood', 'helm', 'kettle', 'greathelm', 'mask', 'horns', 'none', 'crown', 'beak', 'executioner'];
const FURS = [['#5a4a3c', '#8a7058'], ['#3a3a2a', '#6a5a40'], ['#4a4a52', '#7a7a86'], ['#6a3a20', '#a07050'], ['#2a2a30', '#505060']];

// Оружие: дальность, вес, анимации
const WEAPONS = {
  sword: { reach: 70, heavy: 1, anims: ['slash', 'back', 'thrust', 'overhead', 'upper'] },
  greatsword: { reach: 96, heavy: 1.35, anims: ['slash', 'back', 'overhead', 'sweep'] },
  spear: { reach: 118, heavy: 1, anims: ['thrust', 'thrust', 'sweep', 'upper'] },
  axe: { reach: 82, heavy: 1.25, anims: ['slash', 'back', 'overhead', 'sweep'] },
  dagger: { reach: 52, heavy: 0.75, anims: ['slash', 'back', 'thrust', 'upper'] },
  rapier: { reach: 90, heavy: 0.85, anims: ['thrust', 'thrust', 'slash'] },
  scythe: { reach: 135, heavy: 1.15, anims: ['slash', 'back', 'sweep', 'overhead'] },
  club: { reach: 76, heavy: 1.3, anims: ['slash', 'back', 'overhead'] },
  staff: { reach: 74, heavy: 0.9, anims: ['slash', 'thrust', 'overhead'] },
};

export function randomSeed() {
  return 1 + Math.floor(Math.random() * 999999);
}

export function generate(opts) {
  const o = Object.assign({}, GEN_DEFAULTS, opts);
  const seed = o.seed || randomSeed();
  const rng = makeRng(seed * 7919 + o.difficulty * 31 + o.count * 7 + (o.boss ? 3 : 0));
  const k = clamp((o.difficulty - 1) / 9, 0, 1);
  const themeKeys = Object.keys(THEMES);
  const theme = rng.pick(themeKeys);
  const fighters = [];
  for (let i = 0; i < o.count; i++) fighters.push(makeFighter(rng, o, k, i, theme));
  const title = o.count > 1 ? fighters.map((f) => f.name).join(' и ') : fighters[0].name;
  return {
    seed, opts: Object.assign({}, o, { seed }), theme, fighters, name: title,
    maxAttackers: o.count > 1 && o.difficulty >= 8 ? 2 : 1,
  };
}

function makeFighter(rng, o, k, idx, theme) {
  let body = o.body === 'any' ? rng.weighted(['human', 'beast', 'spirit'], (b) => (b === 'human' ? 3 : 1)) : o.body;
  const nounPair = rng.pick(NOUNS[body]);
  const fem = nounPair[1] === 1;
  const adj = rng.pick(ADJ)[fem ? 1 : 0];
  let name = adj + ' ' + nounPair[0];
  if (o.boss && idx === 0) name = rng.pick(PERSONAL)[fem ? 1 : 0] + ', ' + name.toLowerCase();
  const groupMul = o.count > 1 ? 0.6 : 1;

  const big = body !== 'spirit' && rng.chance(0.25 + (o.boss ? 0.3 : 0));
  const scale = body === 'beast' ? (big ? rng.range(1.2, 1.5) : rng.range(0.75, 1.05)) : big ? rng.range(1.2, 1.5) : rng.range(0.95, 1.1);
  const speed = lerp(0.85, 1.15, k) * (big ? 0.92 : 1);
  const hp = Math.round((70 + 520 * k) * (o.boss ? 1.6 : 1) * groupMul * (big ? 1.25 : 1));
  const def = {
    id: 'gen' + idx, name, title: o.boss ? 'Порождение пепла' : '', boss: o.boss, body, scale,
    hp, post: Math.round((50 + 230 * k) * (o.boss ? 1.3 : 1) * (big ? 1.2 : 1)),
    speed, move: body === 'beast' ? lerp(170, 240, k) : lerp(90, 150, k) * (big ? 0.8 : 1),
    aggr: lerp(0.35, 0.8, k), rest: [lerp(1.4, 0.35, k), lerp(2.2, 0.85, k)],
    flinch: k < 0.35 && !o.boss && !big, armor: big && rng.chance(0.6),
    theme, moves: [], phases: [],
  };
  const dmgBase = lerp(10, 24, k);
  const windMul = lerp(1.25, 0.75, k);
  const comboMax = 1 + Math.round(k * 3.5);
  const moves = def.moves;
  let id = 0;
  const nid = (s) => s + (id++);
  const W = (x) => x * windMul;

  if (body === 'beast') {
    const [fur, belly] = rng.pick(FURS);
    def.look = { fur, belly, eye: rng.pick(EYES), skin: '#2a2418', horns: big && rng.chance(0.6) };
    def.prefDist = 50;
    const reach = 50 * scale;
    moves.push({ id: nid('bite'), min: -80, max: 60, w: 3, steps: [step('bite', W(0.6), dmgBase, reach, { lunge: 30, rec: 0.5 })] });
    const n = Math.max(2, comboMax);
    const cs = [];
    for (let i = 0; i < n; i++) cs.push(step(i % 3 === 2 ? 'bite' : 'swipe', i ? W(0.3) : W(0.55), dmgBase * 0.8, reach + 16, { lunge: 18, rec: i === n - 1 ? 0.65 : 0.15 }));
    moves.push({ id: nid('swipes'), min: -80, max: 60, w: 2, steps: cs });
    moves.push({ id: nid('pounce'), min: 100, max: 460, w: 2, cd: 3, steps: [big
      ? step('pounce', W(0.85), dmgBase * 1.3, 50, { leap: 180, knock: true, noParry: true, rec: 0.8 })
      : step('pounce', W(0.6), dmgBase * 1.1, 50, { dash: 220, act: 0.28, rec: 0.6 })] });
    if (o.perilous && k > 0.25) moves.push({ id: nid('tail'), min: -80, max: 40, w: 1, cd: 3, steps: [step('tail', W(0.7), dmgBase * 1.1, 80, { low: true, perilous: true, around: true, rec: 0.7 })] });
    if (k > 0.4) moves.push({ id: nid('roar'), min: -80, max: 300, w: 0.6, cd: 9, steps: [step('roar', 0.7, 0, 0, { roar: { radius: 260, push: 400, st: 30 }, act: 0.5, rec: 0.6 })] });
    if (rng.chance(k)) moves.push({ id: nid('delay'), min: -80, max: 60, w: 1, steps: [step('bite', W(1.2), dmgBase * 1.2, reach, { lunge: 40, rec: 0.6 })] });
  } else {
    const pal = rng.pick(PALETTES);
    const ranged = o.ranged && rng.chance(body === 'spirit' ? 0.6 : 0.3);
    const caster = ranged && rng.chance(0.55);
    const wname = caster ? 'staff' : ranged ? 'bow' : rng.pick(Object.keys(WEAPONS).filter((x) => x !== 'staff'));
    const wp = WEAPONS[wname] || WEAPONS.sword;
    def.look = {
      armor: pal.armor, cloth: pal.cloth, trim: pal.trim, skin: rng.pick(SKINS), eye: rng.pick(EYES),
      helm: body === 'spirit' ? rng.pick(['hood', 'witch', 'mask', 'void']) : rng.pick(HELMS),
      weapon: wname, dual: (wname === 'dagger' || wname === 'axe') && rng.chance(0.5),
      shield: (wname === 'sword' || wname === 'club') && rng.chance(0.35) ? rng.pick(['round', 'kite']) : null,
      cape: rng.chance(0.6) ? pal.cloth : null,
      robe: body === 'spirit', glow: body === 'spirit' ? pal.trim : null, alpha: body === 'spirit' ? 0.82 : 1,
      orb: caster ? pal.trim : null,
    };
    if (body === 'spirit') { def.ghost = true; def.hover = true; }
    if (def.look.shield) def.guard = lerp(0.15, 0.45, k);
    if (k > 0.55 && rng.chance(0.35)) { def.guard = lerp(0.2, 0.4, k); def.deflect = true; }
    if (rng.chance(0.5)) def.evade = rng.range(0.1, 0.25 + 0.25 * k);
    const reach = (ranged && !caster ? 54 : wp.reach) * Math.sqrt(scale);
    const hv = wp.heavy * (big ? 1.2 : 1);
    const pickAnim = () => rng.pick(wp.anims.length ? wp.anims : ['slash']);
    // серии
    const combos = 1 + Math.round(k * 1.5);
    for (let c = 0; c < combos; c++) {
      const n = rng.int(1, comboMax);
      const st = [];
      for (let i = 0; i < n; i++) {
        const last = i === n - 1;
        st.push(step(pickAnim(), (i ? W(0.32) : W(0.62)) * hv, dmgBase * (last ? 1.2 : 0.85) * hv, reach, { lunge: 18, rec: last ? 0.55 * hv : 0.16 }));
      }
      moves.push({ id: nid('combo'), min: -70, max: Math.max(60, reach - 10), w: 3 - c * 0.5, steps: st });
    }
    // задержанный удар
    if (k > 0.2 || rng.chance(0.4)) moves.push({ id: nid('delay'), min: -70, max: Math.max(60, reach - 10), w: 1 + k, steps: [step(rng.pick(['overhead', 'slash', 'thrust']), W(1.25) * hv, dmgBase * 1.35 * hv, reach, { lunge: 24, knock: hv > 1.2, rec: 0.7 })] });
    // рывок
    moves.push({ id: nid('dash'), min: 110, max: 420, w: 1.5, cd: 3, steps: [step('thrust', W(0.75), dmgBase * 1.2, Math.min(reach, 80), { dash: 240, act: 0.28, perilous: o.perilous && rng.chance(0.4 + 0.3 * k), rec: 0.7 })] });
    if (o.perilous && k > 0.15) {
      if (rng.chance(0.6)) moves.push({ id: nid('sweep'), min: -70, max: reach - 10, w: 1, cd: 3, steps: [step('sweep', W(0.75) * hv, dmgBase * 1.1, reach + 10, { low: true, perilous: true, rec: 0.7 })] });
      if (big || rng.chance(0.4)) moves.push({ id: nid('grab'), min: -70, max: 40, w: 1, cd: 5, steps: [step('grab', W(0.75), dmgBase * 1.7, 50, { perilous: true, knock: true, lunge: 40, rec: 1.0 })] });
    }
    if (big && k > 0.3) moves.push({ id: nid('leap'), min: 80, max: 480, w: 1.2, cd: 4, steps: [step('leap', W(0.9), dmgBase * 1.4, 64, { leap: 240, knock: true, noParry: true, rec: 0.9 })] });
    if (body === 'spirit' || (k > 0.6 && rng.chance(0.3))) {
      moves.push({ id: nid('blink'), min: -70, max: 600, w: 1.5, cd: 3.5, steps: [step(pickAnim(), W(0.7), dmgBase, reach, { teleport: 'behind', lunge: 20, rec: 0.6 })] });
    }
    if (ranged) {
      def.prefDist = caster ? 240 : 330;
      def.kite = true;
      if (caster) {
        const kind = rng.pick(['fire', 'orb', 'void']);
        moves.push({ id: nid('bolt'), min: 80, max: 900, w: 3, steps: [step('cast', W(0.7), 0, 0, { proj: { kind, speed: lerp(380, 560, k), dmg: dmgBase * 0.9, r: 11, count: k > 0.6 ? 3 : 1, spread: 0.15 } })] });
        const akind = kind === 'orb' ? 'lightning' : kind;
        moves.push({ id: nid('area'), min: 0, max: 900, w: 2, cd: 3, steps: [step('cast', W(0.8), 0, 0, { area: { at: 'player', kind: akind, count: 1 + Math.round(k * 3), gap: 130, w: 80, delay: lerp(0.95, 0.65, k), stagger: 0.12, dmg: dmgBase * 1.2 }, rec: 0.6 })] });
      } else {
        moves.push({ id: nid('arrow'), min: 120, max: 900, w: 3, steps: [step('bow', W(0.75), 0, 0, { proj: { kind: 'arrow', speed: lerp(560, 760, k), dmg: dmgBase * 0.9, r: 6 } })] });
        if (k > 0.3) moves.push({ id: nid('volley'), min: 200, max: 900, w: 1, cd: 4, steps: [step('bow', W(1.0), 0, 0, { proj: { kind: 'arrow', speed: 600, dmg: dmgBase * 0.7, count: 3, grav: 900, time: 0.9, r: 6 }, rec: 0.6 })] });
      }
      moves.push({ id: nid('blink'), min: -80, max: 90, w: 1.5, cd: 2.5, steps: [step('cast', 0.3, 0, 0, { teleport: 'far', rec: 0.2 })] });
    } else if (o.ranged && k > 0.4 && rng.chance(0.4)) {
      moves.push({ id: nid('wave'), min: 150, max: 600, w: 1, cd: 3, steps: [step('slash', W(0.75), 0, 0, { proj: { kind: 'wave', speed: 500, dmg: dmgBase, r: 16, aim: false, hy: 0.45 } })] });
    }
  }

  if (o.boss) {
    const phaseMoves = [];
    // сильнее во второй фазе
    if (o.ranged) phaseMoves.push({ id: nid('pillars'), min: -80, max: 900, w: 1.5, cd: 4, ph: 1, steps: [step('cast', W(0.85), 0, 0, { area: { at: 'player', kind: rng.pick(['fire', 'void', 'lightning']), count: 3, gap: 150, w: 90, delay: 0.75, stagger: 0.1, dmg: dmgBase * 1.2 }, rec: 0.6 })] });
    const n = Math.max(3, comboMax + 1);
    const st = [];
    for (let i = 0; i < n; i++) st.push(step(body === 'beast' ? 'swipe' : 'slash', i ? W(0.28) : W(0.55), dmgBase * 0.9, body === 'beast' ? 66 : 80, { lunge: 18, rec: i === n - 1 ? 0.8 : 0.14 }));
    phaseMoves.push({ id: nid('frenzy'), min: -80, max: 60, w: 2, cd: 3, ph: 1, steps: st });
    def.phases.push({ at: 0.5, speed: 1.12, aggr: 0.15, aura: rng.pick(['#ff6020', '#9060ff', '#60c0ff', '#ff3040']), msg: 'Вторая фаза', moves: phaseMoves });
    def.flinch = false;
  }
  if (o.count > 1) def.enrage = { speed: 1.15, aggr: 0.15, aura: '#ff4040' };
  for (const m of def.moves) for (const s of m.steps) s.dmg = Math.round(s.dmg);
  return def;
}

function step(anim, wind, dmg, reach, o = {}) {
  return Object.assign({ anim, wind: Math.round(wind * 100) / 100, act: 0.12, rec: 0.45, dmg: Math.round(dmg), reach: Math.round(reach) }, o);
}
