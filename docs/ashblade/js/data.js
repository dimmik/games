// 25 противников пути — от лёгкого к сложному — и арены.
//
// Ход (move): { id, min, max — на каком расстоянии от края героя применять, w — вес выбора, cd — перезарядка,
//   ph — с какой фазы босса, steps: [удар...] }.
// Удар (step): { anim, wind — замах, act — активная часть, rec — восстановление (сек), dmg, reach — дальность от края,
//   lunge — рывок вперёд во время удара, dash — длинный рывок, perilous — нельзя блокировать и парировать,
//   noParry — только блок, low — низкий (можно перепрыгнуть), knock — сбивает с ног, armor — не прерывается,
//   leap — прыжок на героя (высота), around — бьёт в обе стороны, proj — снаряд, area — зона на земле,
//   roar — рёв (отталкивает, отнимает выносливость), teleport — 'behind' | 'front' | 'far', step — подшаг }.

const S = (anim, wind, dmg, reach, o = {}) => Object.assign({ anim, wind, act: 0.12, rec: 0.45, dmg, reach }, o);
const M = (id, min, max, w, steps, o = {}) => Object.assign({ id, min, max, w, steps }, o);
// звено серии: короткое восстановление
const C = (anim, wind, dmg, reach, o = {}) => S(anim, wind, dmg, reach, Object.assign({ rec: 0.16 }, o));

export const THEMES = {
  ruins: { name: 'Руины заставы', sky: ['#2b2f3a', '#6b5a52'], far: '#3a3a46', mid: '#2a2a33', ground: '#3b342f', groundTop: '#5a4d42', fog: 'rgba(190,160,140,0.10)', particles: 'ash', props: 'ruins', light: '#ffb070' },
  forest: { name: 'Ольховая чаща', sky: ['#1c2a26', '#4b5d4a'], far: '#22332c', mid: '#18241f', ground: '#2a2a1f', groundTop: '#47482f', fog: 'rgba(150,190,160,0.10)', particles: 'leaves', props: 'forest', light: '#b8e0a0' },
  castle: { name: 'Внутренний двор', sky: ['#1e2233', '#545a74'], far: '#2c3044', mid: '#22253a', ground: '#34343c', groundTop: '#595a66', fog: 'rgba(170,180,220,0.08)', particles: 'snow', props: 'castle', light: '#c8d0ff' },
  swamp: { name: 'Гнилые топи', sky: ['#1a2422', '#3f4a33'], far: '#26302a', mid: '#1b2420', ground: '#232a1e', groundTop: '#3c4a2e', fog: 'rgba(140,170,110,0.14)', particles: 'motes', props: 'swamp', light: '#c0e070' },
  cave: { name: 'Глубокая шахта', sky: ['#0e0d12', '#2a2230'], far: '#1c1820', mid: '#141117', ground: '#221d22', groundTop: '#3e3540', fog: 'rgba(120,90,140,0.10)', particles: 'motes', props: 'cave', light: '#a080ff' },
  snow: { name: 'Перевал', sky: ['#3a4456', '#a6b0bf'], far: '#7a8496', mid: '#56607a', ground: '#8a929e', groundTop: '#dfe6ee', fog: 'rgba(230,240,255,0.14)', particles: 'snow', props: 'snow', light: '#e0f0ff' },
  temple: { name: 'Храм огня', sky: ['#2a120e', '#7a3a1c'], far: '#4a2418', mid: '#331812', ground: '#3a2018', groundTop: '#6a3a22', fog: 'rgba(255,140,60,0.10)', particles: 'embers', props: 'temple', light: '#ff9040' },
  ember: { name: 'Пепельный трон', sky: ['#160c0c', '#4a1e14'], far: '#2a1410', mid: '#1c0e0c', ground: '#241612', groundTop: '#4a2a1e', fog: 'rgba(255,100,40,0.12)', particles: 'embers', props: 'throne', light: '#ff7030' },
  void: { name: 'Край пустоты', sky: ['#07060e', '#241a3a'], far: '#161226', mid: '#0e0b1a', ground: '#141020', groundTop: '#3a2e5a', fog: 'rgba(160,120,255,0.10)', particles: 'void', props: 'void', light: '#b090ff' },
};

// ---------------------------------------------------------------- противники
export const ENEMIES = [
  // 1
  {
    id: 'acolyte', name: 'Пепельный послушник', title: 'Тот, кто учит держать меч',
    hp: 60, post: 50, speed: 0.85, move: 90, aggr: 0.35, rest: [1.4, 2.2], theme: 'ruins',
    look: { armor: '#5d5249', cloth: '#7a6a58', skin: '#b39a86', trim: '#8a7a60', helm: 'hood', weapon: 'sword', eye: '#ffcf8a' },
    moves: [
      M('slash', -60, 60, 3, [S('slash', 0.85, 12, 64, { lunge: 16 })]),
      M('thrust', 20, 110, 1, [S('thrust', 0.9, 12, 90, { lunge: 40 })]),
    ],
  },
  // 2
  {
    id: 'sentinel', name: 'Ржавый часовой', title: 'Стоит здесь сто лет',
    hp: 90, post: 70, speed: 0.95, move: 95, aggr: 0.45, rest: [1.0, 1.8], guard: 0.25, theme: 'ruins',
    look: { armor: '#6e6a64', cloth: '#5a3a2a', skin: '#a08a78', trim: '#9a5a30', helm: 'helm', weapon: 'sword', shield: 'round', eye: '#ffb060' },
    moves: [
      M('slash', -60, 60, 3, [S('slash', 0.7, 13, 66, { lunge: 14 })]),
      M('combo', -60, 60, 2, [C('slash', 0.65, 11, 66, { lunge: 10 }), S('back', 0.35, 11, 66, { lunge: 16 })]),
      M('thrust', 20, 120, 1, [S('thrust', 0.75, 14, 92, { lunge: 44 })]),
    ],
  },
  // 3
  {
    id: 'hound', name: 'Падальщик', title: 'Пёс без хозяина',
    body: 'beast', scale: 0.75, hp: 70, post: 45, speed: 1.15, move: 230, aggr: 0.7, rest: [0.5, 1.1], prefDist: 60, theme: 'forest',
    look: { fur: '#5a4a3c', belly: '#8a7058', eye: '#ffd040', skin: '#3a2e26' },
    moves: [
      M('bite', -60, 50, 3, [S('bite', 0.45, 10, 46, { lunge: 24, rec: 0.4 })]),
      M('double', -60, 50, 2, [C('bite', 0.42, 9, 46, { lunge: 20 }), S('bite', 0.3, 9, 46, { lunge: 24, rec: 0.5 })]),
      M('pounce', 90, 300, 2, [S('pounce', 0.6, 14, 50, { dash: 220, act: 0.28, rec: 0.6 })], { cd: 2 }),
    ],
  },
  // 4
  {
    id: 'spearman', name: 'Копейщик заставы', title: 'Держит дистанцию',
    hp: 110, post: 90, speed: 1, move: 100, aggr: 0.5, rest: [0.9, 1.6], prefDist: 75, theme: 'ruins',
    look: { armor: '#5a5650', cloth: '#3a4a5a', skin: '#a8907a', trim: '#7a8a9a', helm: 'kettle', weapon: 'spear', eye: '#ffd090' },
    moves: [
      M('thrust', -40, 130, 3, [S('thrust', 0.6, 13, 118, { lunge: 24 })]),
      M('delayed', 20, 130, 1.5, [S('thrust', 1.15, 16, 118, { lunge: 34 })]),
      M('triple', 0, 130, 1.5, [C('thrust', 0.5, 9, 112), C('thrust', 0.28, 9, 112), S('thrust', 0.4, 12, 118, { lunge: 30 })]),
      M('sweep', -40, 100, 1, [S('sweep', 0.7, 15, 110, { low: true, perilous: true })], { cd: 3 }),
    ],
  },
  // 5 — босс
  {
    id: 'gatekeeper', name: 'Привратник Ульрих', title: 'Страж Ржавых врат', boss: true,
    scale: 1.35, hp: 460, post: 210, speed: 0.95, move: 110, aggr: 0.6, rest: [0.8, 1.4], flinch: false, theme: 'castle',
    look: { armor: '#7a7c84', cloth: '#6a2020', skin: '#9a8070', trim: '#c0a060', helm: 'greathelm', weapon: 'greatsword', cape: '#5a1a1a', eye: '#ff9040' },
    moves: [
      M('cleave', -80, 80, 3, [C('slash', 0.8, 20, 96, { lunge: 24 }), S('back', 0.55, 20, 96, { lunge: 24, rec: 0.7 })]),
      M('slam', -80, 70, 2, [S('overhead', 1.05, 30, 86, { knock: true, rec: 0.9, lunge: 20 })]),
      M('charge', 120, 420, 1.5, [S('thrust', 0.95, 28, 70, { perilous: true, dash: 330, act: 0.35, rec: 0.9 })], { cd: 4 }),
      M('delay', -60, 80, 1, [S('slash', 1.4, 22, 96, { lunge: 30, rec: 0.6 })]),
      M('spin', -80, 60, 2, [C('sweep', 0.6, 18, 90, { around: true }), S('sweep', 0.4, 18, 90, { around: true, rec: 0.8 })], { ph: 1, cd: 3 }),
      M('leap', 60, 420, 1.5, [S('leap', 0.9, 28, 60, { leap: 220, knock: true, noParry: true, rec: 0.9 })], { ph: 1, cd: 5 }),
    ],
    phases: [{ at: 0.5, speed: 1.12, aggr: 0.15, aura: '#ff8040', msg: 'Ульрих срывает цепи с клинка' }],
  },
  // 6
  {
    id: 'daggers', name: 'Сестра кинжалов', title: 'Быстрее мысли',
    hp: 120, post: 80, speed: 1.15, move: 160, aggr: 0.65, rest: [0.6, 1.2], evade: 0.35, theme: 'castle',
    look: { armor: '#3a3440', cloth: '#2a2030', skin: '#c0a090', trim: '#8a60a0', helm: 'mask', weapon: 'dagger', dual: true, cape: '#2a1a34', eye: '#e080ff' },
    moves: [
      M('flurry', -60, 50, 3, [C('slash', 0.4, 7, 50, { lunge: 16 }), C('back', 0.22, 7, 50, { lunge: 14 }), S('thrust', 0.3, 10, 56, { lunge: 30, rec: 0.55 })]),
      M('stab', 40, 200, 2, [S('thrust', 0.5, 12, 56, { dash: 170, act: 0.22 })]),
      M('knives', 140, 500, 1.5, [S('throw', 0.5, 0, 0, { proj: { kind: 'knife', speed: 640, dmg: 8, count: 3, spread: 0.12, r: 6 }, rec: 0.5 })], { cd: 2.5 }),
      M('delay', -60, 50, 1, [S('upper', 0.95, 13, 54, { lunge: 24 })]),
    ],
  },
  // 7
  {
    id: 'archer', name: 'Лучник-отступник', title: 'Стреляет и уходит',
    hp: 90, post: 70, speed: 1, move: 130, aggr: 0.6, rest: [0.6, 1.3], prefDist: 360, kite: true, evade: 0.3, theme: 'forest',
    look: { armor: '#4a4a32', cloth: '#3a4a2a', skin: '#b09078', trim: '#7a6a3a', helm: 'hood', weapon: 'bow', cape: '#2e3a22', eye: '#e0ff90' },
    moves: [
      M('arrow', 120, 900, 3, [S('bow', 0.75, 0, 0, { proj: { kind: 'arrow', speed: 700, dmg: 12, r: 6 } })]),
      M('volley', 200, 900, 1, [S('bow', 1.0, 0, 0, { proj: { kind: 'arrow', speed: 620, dmg: 9, count: 3, spread: 0.0, grav: 900, time: 0.9, r: 6 }, rec: 0.6 })], { cd: 4 }),
      M('kick', -60, 60, 2, [S('kick', 0.5, 9, 50, { rec: 0.3 })]),
      M('knife', -60, 70, 1, [C('slash', 0.55, 9, 54), S('back', 0.3, 9, 54, { rec: 0.5 })]),
    ],
  },
  // 8
  {
    id: 'brute', name: 'Болотный громила', title: 'Медленный, но одного удара хватит',
    scale: 1.25, bulk: 1.45, hp: 230, post: 150, speed: 0.85, move: 80, aggr: 0.5, rest: [1.0, 1.8], flinch: false, armor: true, theme: 'swamp',
    look: { armor: '#4a4a3a', cloth: '#5a4a2a', skin: '#7a8a6a', trim: '#6a5a3a', helm: 'none', weapon: 'club', eye: '#e0ff60' },
    moves: [
      M('slam', -60, 60, 3, [S('overhead', 1.0, 26, 74, { knock: true, rec: 0.9 })]),
      M('swings', -60, 60, 2, [C('slash', 0.85, 18, 74), S('back', 0.6, 18, 74, { rec: 0.8 })]),
      M('sweep', -60, 60, 1.5, [S('sweep', 0.85, 20, 80, { low: true, perilous: true, rec: 0.8 })], { cd: 3 }),
      M('grab', -60, 40, 1, [S('grab', 0.75, 32, 46, { perilous: true, knock: true, lunge: 30, rec: 1.0 })], { cd: 5 }),
    ],
  },
  // 9
  {
    id: 'plague', name: 'Чумной знахарь', title: 'Лечит от жизни',
    hp: 130, post: 90, speed: 1, move: 105, aggr: 0.55, rest: [0.8, 1.5], prefDist: 230, kite: true, theme: 'swamp',
    look: { armor: '#3a3a30', cloth: '#4a4030', skin: '#a09070', trim: '#70a040', helm: 'beak', weapon: 'staff', cape: '#30301e', eye: '#a0ff60' },
    moves: [
      M('flask', 120, 800, 3, [S('throw', 0.7, 0, 0, { proj: { kind: 'flask', grav: 1400, time: 0.85, dmg: 10, r: 8, onGround: { kind: 'poison', w: 120, h: 70, delay: 0.05, active: 0.9, dmg: 10, perilous: true, low: true } } })]),
      M('staff', -60, 70, 2, [C('slash', 0.6, 12, 72), S('thrust', 0.4, 12, 80, { lunge: 20, rec: 0.5 })]),
      M('cloud', -60, 60, 1, [S('cast', 0.8, 0, 0, { area: { at: 'self', kind: 'poison', w: 200, h: 90, delay: 0.55, active: 0.6, dmg: 14 }, rec: 0.6 })], { cd: 5 }),
    ],
  },
  // 10 — босс
  {
    id: 'alderbeast', name: 'Зверь Ольховой чащи', title: 'Хозяин леса', boss: true,
    body: 'beast', scale: 1.45, hp: 620, post: 240, speed: 1.0, move: 200, aggr: 0.65, rest: [0.6, 1.2], flinch: false, prefDist: 50, theme: 'forest',
    look: { fur: '#3a3a2a', belly: '#6a5a40', eye: '#ff6020', skin: '#2a2418', horns: true },
    moves: [
      M('swipes', -80, 60, 3, [C('swipe', 0.6, 15, 70, { lunge: 20 }), S('swipe', 0.4, 15, 70, { lunge: 20, rec: 0.6 })]),
      M('bite', -80, 60, 2, [S('bite', 0.75, 22, 64, { lunge: 40, rec: 0.7 })]),
      M('pounce', 100, 460, 2, [S('pounce', 0.85, 26, 50, { leap: 170, knock: true, noParry: true, rec: 0.8 })], { cd: 3 }),
      M('tail', -80, 40, 1, [S('tail', 0.7, 18, 80, { low: true, perilous: true, around: true, rec: 0.7 })], { cd: 3 }),
      M('roar', -80, 300, 0.6, [S('roar', 0.7, 0, 0, { roar: { radius: 260, push: 420, st: 30 }, act: 0.5, rec: 0.6 })], { cd: 9 }),
      M('frenzy', -80, 60, 2, [C('swipe', 0.5, 12, 70, { lunge: 16 }), C('swipe', 0.25, 12, 70, { lunge: 16 }), C('bite', 0.35, 14, 64, { lunge: 24 }), S('swipe', 0.45, 16, 70, { lunge: 30, rec: 0.9 })], { ph: 1, cd: 2 }),
    ],
    phases: [{ at: 0.5, speed: 1.18, aggr: 0.15, aura: '#ff4020', msg: 'Зверь впадает в ярость' }],
  },
  // 11
  {
    id: 'exile', name: 'Рыцарь-изгнанник', title: 'Щит помнит каждый удар',
    hp: 240, post: 170, speed: 1, move: 110, aggr: 0.55, rest: [0.7, 1.4], guard: 0.45, riposte: 'riposte', flinch: false, theme: 'castle',
    look: { armor: '#8a8a90', cloth: '#203050', skin: '#a08878', trim: '#c0c0c8', helm: 'greathelm', weapon: 'sword', shield: 'kite', cape: '#203050', eye: '#90c0ff' },
    moves: [
      M('combo', -60, 60, 3, [C('slash', 0.6, 14, 70, { lunge: 14 }), C('back', 0.35, 14, 70, { lunge: 14 }), S('thrust', 0.6, 17, 84, { lunge: 30, rec: 0.6 })]),
      M('bash', -60, 40, 1.5, [S('bash', 0.55, 10, 44, { noParry: true, lunge: 20, rec: 0.3 }), S('overhead', 0.5, 20, 74, { lunge: 16 })]),
      M('delay', -60, 60, 1.5, [S('overhead', 1.25, 20, 74, { lunge: 20, rec: 0.6 })]),
      M('lunge', 80, 300, 1.5, [S('thrust', 0.8, 22, 70, { perilous: true, dash: 230, act: 0.25, rec: 0.7 })], { cd: 3 }),
      M('riposte', -60, 80, 0, [S('thrust', 0.35, 14, 80, { lunge: 20, rec: 0.5 })]),
    ],
  },
  // 12
  {
    id: 'phantom', name: 'Призрачный мечник', title: 'Его нет там, где ты смотришь',
    ghost: true, hover: true, hp: 180, post: 120, speed: 1.05, move: 120, aggr: 0.6, rest: [0.7, 1.3], evade: 0.3, theme: 'cave',
    look: { armor: '#4a5a70', cloth: '#30405a', skin: '#a0c0e0', trim: '#80d0ff', helm: 'hood', weapon: 'sword', robe: true, glow: '#80d0ff', eye: '#c0f0ff', alpha: 0.8 },
    moves: [
      M('combo', -60, 60, 3, [C('slash', 0.55, 13, 70, { lunge: 16 }), S('back', 0.35, 13, 70, { lunge: 20, rec: 0.55 })]),
      M('behind', -60, 500, 2, [S('slash', 0.7, 16, 70, { teleport: 'behind', lunge: 20, rec: 0.6 })], { cd: 3 }),
      M('blinks', -60, 500, 1, [C('thrust', 0.65, 12, 80, { teleport: 'front', lunge: 30 }), C('slash', 0.6, 12, 70, { teleport: 'behind', lunge: 16 }), S('overhead', 0.7, 18, 70, { teleport: 'front', rec: 0.8 })], { cd: 6 }),
      M('wave', 150, 600, 1, [S('slash', 0.7, 0, 0, { proj: { kind: 'wave', speed: 520, dmg: 13, r: 16, aim: false, hy: 0.45 } })], { cd: 3 }),
    ],
  },
  // 13
  {
    id: 'executioner', name: 'Палач', title: 'Никогда не торопится',
    scale: 1.3, bulk: 1.3, hp: 340, post: 220, speed: 0.9, move: 80, aggr: 0.5, rest: [0.9, 1.6], armor: true, flinch: false, theme: 'ruins',
    look: { armor: '#3a3030', cloth: '#2a1a1a', skin: '#8a7060', trim: '#6a2a2a', helm: 'executioner', weapon: 'axe', eye: '#ff4040' },
    moves: [
      M('overhead', -60, 70, 3, [S('overhead', 1.45, 34, 84, { knock: true, rec: 1.0 })]),
      M('sweeps', -60, 70, 2, [C('sweep', 0.9, 20, 88, {}), S('back', 0.6, 22, 88, { rec: 0.9 })]),
      M('spin', -60, 50, 1, [C('sweep', 0.8, 16, 84, { around: true }), C('sweep', 0.3, 16, 84, { around: true }), S('sweep', 0.3, 20, 84, { around: true, rec: 1.1 })], { cd: 5 }),
      M('grab', -60, 40, 1, [S('grab', 0.8, 40, 46, { perilous: true, knock: true, lunge: 40, rec: 1.0 })], { cd: 5 }),
      M('feint', -60, 70, 1, [S('overhead', 2.0, 36, 84, { knock: true, rec: 0.9 })], { cd: 4 }),
    ],
  },
  // 14
  {
    id: 'pyre', name: 'Жрец костра', title: 'Огонь слушает его',
    hp: 220, post: 140, speed: 1, move: 100, aggr: 0.6, rest: [0.7, 1.3], prefDist: 260, kite: true, theme: 'temple',
    look: { armor: '#5a3a2a', cloth: '#8a3018', skin: '#b08068', trim: '#ffb040', helm: 'crown', weapon: 'staff', orb: '#ff8030', cape: '#6a2010', eye: '#ffd060' },
    moves: [
      M('fireball', 120, 900, 3, [S('cast', 0.7, 0, 0, { proj: { kind: 'fire', speed: 460, dmg: 14, r: 12 } })]),
      M('pillars', 60, 900, 2, [S('cast', 0.8, 0, 0, { area: { at: 'player', kind: 'fire', count: 3, gap: 130, w: 80, delay: 0.75, stagger: 0.15, dmg: 18 }, rec: 0.6 })], { cd: 3 }),
      M('flamewave', 60, 600, 1, [S('sweep', 0.8, 0, 0, { proj: { kind: 'flamewave', speed: 420, dmg: 16, r: 18, low: true, perilous: true, aim: false } })], { cd: 3 }),
      M('staff', -60, 70, 2, [C('slash', 0.55, 14, 74), S('overhead', 0.5, 16, 74, { rec: 0.6 })]),
    ],
  },
  // 15 — босс: двое
  {
    id: 'twins', name: 'Брат и сестра Вейл', title: 'Вдвоём они непобедимы', boss: true, theme: 'castle',
    group: ['twinBrother', 'twinSister'],
  },
  // 16
  {
    id: 'golem', name: 'Каменный страж', title: 'Камень не устаёт',
    scale: 1.7, bulk: 1.5, hp: 560, post: 400, speed: 0.85, move: 70, aggr: 0.5, rest: [1.0, 1.7], flinch: false, armor: true, theme: 'cave',
    look: { armor: '#6a6670', cloth: '#4a4650', skin: '#7a7680', trim: '#a080ff', helm: 'stone', weapon: 'fist', eye: '#c0a0ff', stone: true },
    moves: [
      M('slam', -80, 70, 3, [S('overhead', 1.1, 30, 80, { knock: true, rec: 1.0 })]),
      M('punches', -80, 70, 2, [C('thrust', 0.8, 20, 80, { lunge: 20 }), S('thrust', 0.5, 22, 80, { lunge: 30, rec: 0.9 })]),
      M('shock', 40, 700, 2, [S('stomp', 1.0, 0, 0, { proj: { kind: 'shock', speed: 480, dmg: 22, r: 18, low: true, perilous: true, aim: false }, rec: 0.8 })], { cd: 3 }),
      M('stomp', -80, 30, 1.5, [S('stomp', 0.9, 24, 70, { around: true, low: true, perilous: true, rec: 0.9 })], { cd: 3 }),
    ],
  },
  // 17
  {
    id: 'reaper', name: 'Жница', title: 'Коса длиннее твоего меча',
    hp: 300, post: 180, speed: 1.05, move: 130, aggr: 0.6, rest: [0.6, 1.2], prefDist: 80, flinch: false, evade: 0.25, theme: 'snow',
    look: { armor: '#3a3a44', cloth: '#1e1e26', skin: '#d0d0d8', trim: '#a0a0b0', helm: 'hood', weapon: 'scythe', cape: '#1a1a22', eye: '#e0e0ff', robe: true },
    moves: [
      M('reap', -60, 150, 3, [C('slash', 0.65, 16, 140, { lunge: 16 }), S('back', 0.4, 16, 140, { lunge: 16, rec: 0.6 })]),
      M('low', -60, 140, 2, [S('sweep', 0.75, 20, 140, { low: true, perilous: true, rec: 0.7 })], { cd: 2.5 }),
      M('spin', -60, 120, 1, [C('sweep', 0.7, 14, 130, { around: true }), C('sweep', 0.25, 14, 130, { around: true }), S('overhead', 0.5, 22, 130, { rec: 0.9 })], { cd: 4 }),
      M('dash', 140, 450, 1.5, [S('slash', 0.7, 20, 110, { dash: 260, act: 0.3, rec: 0.7 })], { cd: 3 }),
      M('delay', -60, 140, 1, [S('overhead', 1.35, 24, 140, { rec: 0.7 })]),
    ],
  },
  // 18
  {
    id: 'duelist', name: 'Безликий дуэлянт', title: 'Отвечает на каждый выпад',
    hp: 280, post: 200, speed: 1.15, move: 150, aggr: 0.65, rest: [0.5, 1.0], guard: 0.4, deflect: true, riposte: 'riposte', evade: 0.3, flinch: false, theme: 'castle',
    look: { armor: '#d0c8c0', cloth: '#6a1a2a', skin: '#e8e0d8', trim: '#e0c060', helm: 'faceless', weapon: 'rapier', cape: '#6a1a2a', eye: '#ffffff' },
    moves: [
      M('flurry', -60, 80, 3, [C('thrust', 0.45, 9, 88, { lunge: 16 }), C('thrust', 0.2, 9, 88, { lunge: 10 }), C('thrust', 0.2, 9, 88, { lunge: 10 }), C('thrust', 0.2, 9, 88, { lunge: 10 }), S('thrust', 0.45, 14, 92, { lunge: 30, rec: 0.6 })]),
      M('feint', -60, 80, 2, [S('thrust', 1.2, 16, 92, { lunge: 30, rec: 0.5 })]),
      M('cut', -60, 70, 2, [C('slash', 0.45, 12, 70, { lunge: 16 }), S('back', 0.3, 12, 70, { lunge: 16, rec: 0.5 })]),
      M('fleche', 100, 380, 1.5, [S('thrust', 0.6, 22, 80, { perilous: true, dash: 260, act: 0.22, rec: 0.8 })], { cd: 3 }),
      M('riposte', -60, 90, 0, [S('thrust', 0.28, 16, 90, { lunge: 20, rec: 0.5 })]),
    ],
  },
  // 19
  {
    id: 'stormwitch', name: 'Ведьма бури', title: 'Небо отвечает ей',
    ghost: true, hover: true, hp: 260, post: 160, speed: 1.05, move: 120, aggr: 0.6, rest: [0.6, 1.2], prefDist: 300, kite: true, theme: 'snow',
    look: { armor: '#3a4a6a', cloth: '#2a3a5a', skin: '#d8d8f0', trim: '#80c0ff', helm: 'witch', weapon: 'staff', orb: '#a0e0ff', robe: true, glow: '#80c0ff', eye: '#e0f0ff' },
    moves: [
      M('bolt', 60, 900, 3, [S('cast', 0.65, 0, 0, { proj: { kind: 'orb', speed: 520, dmg: 14, r: 11 } })]),
      M('lightning', 0, 900, 3, [S('cast', 0.7, 0, 0, { area: { at: 'player', kind: 'lightning', count: 1, w: 70, delay: 0.75, dmg: 22, lead: true }, rec: 0.4 })], { cd: 1.5 }),
      M('storm', 0, 900, 1, [S('cast', 0.9, 0, 0, { area: { at: 'player', kind: 'lightning', count: 5, gap: 120, w: 70, delay: 0.7, stagger: 0.12, dmg: 20 }, rec: 0.8 })], { cd: 5 }),
      M('blink', -80, 120, 2, [S('cast', 0.3, 0, 0, { teleport: 'far', rec: 0.2 })], { cd: 2 }),
      M('blast', -80, 40, 1.5, [S('cast', 0.6, 18, 60, { around: true, rec: 0.6 })], { cd: 2 }),
    ],
  },
  // 20 — босс
  {
    id: 'ashking', name: 'Пепельный король', title: 'Последний, кто сидел на троне', boss: true,
    scale: 1.4, hp: 900, post: 320, speed: 1.0, move: 120, aggr: 0.65, rest: [0.6, 1.2], flinch: false, theme: 'ember',
    look: { armor: '#4a3a34', cloth: '#7a2a10', skin: '#7a6050', trim: '#e0a040', helm: 'crown', weapon: 'greatsword', cape: '#6a1a08', eye: '#ffa040', embers: true },
    moves: [
      M('cleave', -80, 80, 3, [C('slash', 0.7, 20, 100, { lunge: 24 }), C('back', 0.45, 20, 100, { lunge: 24 }), S('overhead', 0.6, 26, 100, { knock: true, rec: 0.9 })]),
      M('thrust', 20, 160, 2, [S('thrust', 0.8, 24, 120, { lunge: 50, rec: 0.7 })]),
      M('delay', -80, 80, 1.5, [S('slash', 1.5, 26, 100, { lunge: 30, rec: 0.6 })]),
      M('grab', -80, 40, 1, [S('grab', 0.7, 38, 50, { perilous: true, knock: true, lunge: 40, rec: 1.0 })], { cd: 6 }),
      M('charge', 140, 500, 1.5, [S('thrust', 0.9, 28, 70, { perilous: true, dash: 360, act: 0.35, rec: 0.9 })], { cd: 4 }),
      M('firewave', 60, 600, 1.5, [S('overhead', 0.9, 0, 0, { proj: { kind: 'flamewave', speed: 460, dmg: 20, r: 20, low: true, perilous: true, aim: false }, rec: 0.6 })], { ph: 1, cd: 3 }),
      M('pyre', -80, 600, 1.5, [S('overhead', 1.0, 0, 0, { area: { at: 'line', kind: 'fire', count: 6, gap: 95, start: 80, w: 80, delay: 0.5, stagger: 0.12, dmg: 22 }, rec: 0.7 })], { ph: 1, cd: 4 }),
      M('leap', 80, 500, 1.5, [S('leap', 0.95, 30, 70, { leap: 260, knock: true, noParry: true, rec: 0.9 })], { ph: 1, cd: 4 }),
    ],
    phases: [{ at: 0.55, speed: 1.12, aggr: 0.15, aura: '#ff6020', msg: 'Король вспоминает, как горел его город' }],
  },
  // 21
  {
    id: 'berserk', name: 'Кровавый берсерк', title: 'Не знает усталости',
    scale: 1.15, bulk: 1.2, hp: 400, post: 260, speed: 1.1, move: 170, aggr: 0.8, rest: [0.3, 0.8], armor: true, flinch: false, theme: 'snow',
    look: { armor: '#5a3a2a', cloth: '#7a1a1a', skin: '#c09080', trim: '#a0a0a0', helm: 'horns', weapon: 'axe', dual: true, eye: '#ff3030' },
    moves: [
      M('rage', -60, 60, 3, [C('slash', 0.55, 13, 74, { lunge: 16 }), C('back', 0.3, 13, 74, { lunge: 16 }), C('slash', 0.3, 13, 74, { lunge: 16 }), C('back', 0.3, 13, 74, { lunge: 16 }), S('overhead', 0.55, 22, 78, { knock: true, rec: 1.0 })]),
      M('cross', -60, 60, 2, [S('overhead', 0.75, 22, 74, { lunge: 24, rec: 0.6 })]),
      M('leap', 80, 450, 2, [S('leap', 0.8, 24, 60, { leap: 240, noParry: true, rec: 0.7 })], { cd: 3 }),
      M('charge', 100, 400, 1, [S('grab', 0.7, 30, 50, { perilous: true, dash: 280, act: 0.3, knock: true, rec: 0.9 })], { cd: 4 }),
      M('delay', -60, 60, 1, [S('upper', 1.2, 20, 74, { lunge: 20, rec: 0.6 })]),
    ],
  },
  // 22
  {
    id: 'mimic', name: 'Тень-подражатель', title: 'Делает всё, что умеешь ты',
    hp: 300, post: 180, speed: 1.1, move: 230, aggr: 0.7, rest: [0.4, 0.9], guard: 0.35, deflect: true, riposte: 'riposte', evade: 0.45, theme: 'void',
    look: { armor: '#1a1a24', cloth: '#101018', skin: '#202030', trim: '#6040a0', helm: 'hero', weapon: 'sword', cape: '#141420', eye: '#ffffff', shadow: true },
    moves: [
      M('combo', -60, 70, 3, [C('l1', 0.3, 10, 80, { lunge: 24 }), C('l2', 0.18, 10, 80, { lunge: 24 }), S('l3', 0.24, 14, 90, { lunge: 40, rec: 0.5 })]),
      M('heavy', -60, 80, 2, [S('heavy', 0.6, 24, 96, { lunge: 40, rec: 0.6 })]),
      M('delay', -60, 70, 1.5, [S('heavy', 1.15, 24, 96, { lunge: 40, rec: 0.6 })]),
      M('rollcut', 80, 300, 1.5, [S('l3', 0.55, 16, 80, { dash: 210, act: 0.22, rec: 0.5 })], { cd: 2 }),
      M('riposte', -60, 90, 0, [S('l3', 0.26, 16, 90, { lunge: 30, rec: 0.5 })]),
    ],
  },
  // 23
  {
    id: 'dragonknight', name: 'Драконий рыцарь', title: 'Он ел драконье сердце',
    scale: 1.2, hp: 520, post: 260, speed: 1.05, move: 130, aggr: 0.65, rest: [0.5, 1.1], prefDist: 70, flinch: false, theme: 'temple',
    look: { armor: '#4a2a2a', cloth: '#2a1a1a', skin: '#8a6a50', trim: '#e08030', helm: 'dragon', weapon: 'spear', cape: '#5a1a10', eye: '#ffa020' },
    moves: [
      M('thrusts', -60, 140, 3, [C('thrust', 0.55, 14, 128, { lunge: 20 }), C('thrust', 0.3, 14, 128, { lunge: 20 }), S('upper', 0.45, 18, 120, { rec: 0.6 })]),
      M('breath', -60, 220, 2, [S('cast', 0.85, 0, 0, { area: { at: 'line', kind: 'fire', count: 4, gap: 70, start: 50, w: 80, delay: 0.25, stagger: 0.06, dmg: 20, active: 0.5 }, rec: 0.7 })], { cd: 4 }),
      M('dive', 60, 520, 2, [S('leap', 1.0, 30, 70, { leap: 320, knock: true, perilous: true, rec: 0.9 })], { cd: 3.5 }),
      M('sweep', -60, 120, 1.5, [S('sweep', 0.7, 20, 120, { low: true, perilous: true, rec: 0.7 })], { cd: 3 }),
      M('delay', -60, 140, 1, [S('thrust', 1.3, 22, 130, { lunge: 40, rec: 0.6 })]),
    ],
  },
  // 24
  {
    id: 'voidwarden', name: 'Страж пустоты', title: 'Там, где кончается мир', boss: true,
    scale: 1.35, hp: 760, post: 300, speed: 1.0, move: 110, aggr: 0.65, rest: [0.5, 1.1], flinch: false, ghost: true, hover: true, theme: 'void',
    look: { armor: '#2a2440', cloth: '#1a1430', skin: '#3a3060', trim: '#b090ff', helm: 'void', weapon: 'greatsword', robe: true, glow: '#b090ff', eye: '#e0d0ff' },
    moves: [
      M('cleave', -80, 80, 3, [C('slash', 0.75, 20, 100, { lunge: 20 }), S('back', 0.5, 20, 100, { lunge: 20, rec: 0.7 })]),
      M('orbs', 80, 900, 2, [S('cast', 0.8, 0, 0, { proj: { kind: 'void', speed: 380, dmg: 16, count: 3, spread: 0.2, r: 12 } })], { cd: 3 }),
      M('behind', -80, 600, 2, [S('overhead', 0.85, 26, 90, { teleport: 'behind', knock: true, rec: 0.8 })], { cd: 4 }),
      M('grab', -80, 40, 1, [S('grab', 0.75, 38, 56, { perilous: true, knock: true, lunge: 40, rec: 1.0 })], { cd: 5 }),
      M('delay', -80, 80, 1.5, [S('overhead', 1.6, 28, 90, { knock: true, rec: 0.7 })]),
      M('rift', -80, 900, 1.5, [S('cast', 0.9, 0, 0, { area: { at: 'player', kind: 'void', count: 3, gap: 160, w: 100, delay: 0.85, dmg: 24 }, rec: 0.6 })], { ph: 1, cd: 3 }),
      M('chain', -80, 600, 1.5, [C('thrust', 0.6, 18, 100, { teleport: 'front', lunge: 30 }), C('slash', 0.5, 18, 100, { teleport: 'behind', lunge: 20 }), S('overhead', 0.6, 26, 100, { teleport: 'front', knock: true, rec: 0.9 })], { ph: 1, cd: 5 }),
    ],
    phases: [{ at: 0.5, speed: 1.12, aggr: 0.1, aura: '#9060ff', msg: 'Пустота расползается по арене' }],
  },
  // 25 — последний босс
  {
    id: 'lastflame', name: 'Угасающее Пламя', title: 'То, ради чего ты шёл', boss: true,
    scale: 1.25, hp: 1200, post: 340, speed: 1.05, move: 150, aggr: 0.7, rest: [0.4, 0.9], flinch: false, evade: 0.15, theme: 'ember',
    look: { armor: '#c0a070', cloth: '#e0d0a0', skin: '#f0e0c0', trim: '#ffe080', helm: 'halo', weapon: 'sword', cape: '#d0b080', eye: '#ffffff', glow: '#ffd080', embers: true },
    moves: [
      M('combo', -60, 80, 3, [C('slash', 0.5, 16, 84, { lunge: 20 }), C('back', 0.3, 16, 84, { lunge: 20 }), C('thrust', 0.35, 18, 96, { lunge: 30 }), S('upper', 0.45, 20, 84, { rec: 0.7 })]),
      M('delay', -60, 80, 1.5, [S('overhead', 1.35, 26, 90, { lunge: 30, knock: true, rec: 0.6 })]),
      M('dash', 100, 450, 1.5, [S('thrust', 0.6, 24, 80, { perilous: true, dash: 300, act: 0.25, rec: 0.8 })], { cd: 3 }),
      M('sweep', -60, 80, 1, [S('sweep', 0.6, 20, 92, { low: true, perilous: true, rec: 0.6 })], { cd: 3 }),
      M('suns', 80, 900, 2, [S('cast', 0.7, 0, 0, { proj: { kind: 'fire', speed: 520, dmg: 16, count: 3, spread: 0.15, r: 11 } })], { ph: 1, cd: 2.5 }),
      M('pillars', -60, 900, 2, [S('cast', 0.8, 0, 0, { area: { at: 'player', kind: 'fire', count: 3, gap: 150, w: 90, delay: 0.7, stagger: 0.1, dmg: 22 }, rec: 0.5 })], { ph: 1, cd: 3 }),
      M('leap', 80, 500, 1.5, [S('leap', 0.85, 28, 70, { leap: 280, knock: true, noParry: true, rec: 0.8 })], { ph: 1, cd: 4 }),
      M('blinks', -60, 600, 2, [C('slash', 0.55, 18, 84, { teleport: 'behind', lunge: 20 }), C('thrust', 0.5, 18, 96, { teleport: 'front', lunge: 30 }), C('back', 0.45, 18, 84, { teleport: 'behind', lunge: 20 }), S('overhead', 0.6, 30, 90, { teleport: 'front', knock: true, rec: 1.0 })], { ph: 2, cd: 5 }),
      M('nova', -60, 60, 1.5, [S('cast', 0.9, 30, 110, { around: true, perilous: true, knock: true, rec: 0.9 })], { ph: 2, cd: 5 }),
    ],
    phases: [
      { at: 0.66, speed: 1.08, aggr: 0.1, aura: '#ffb040', msg: 'Пламя разгорается' },
      { at: 0.33, speed: 1.12, aggr: 0.1, aura: '#ffffff', msg: 'Последний свет перед тьмой' },
    ],
  },
];

// Участники групповых боёв (не входят в список пути отдельно)
export const EXTRA = {
  twinBrother: {
    id: 'twinBrother', name: 'Брат Вейл', scale: 1.25, hp: 340, post: 200, speed: 0.95, move: 100, aggr: 0.55, rest: [0.8, 1.5], flinch: false,
    enrage: { speed: 1.2, aggr: 0.2, aura: '#ff4040' },
    look: { armor: '#5a5a66', cloth: '#3a1a4a', skin: '#a08070', trim: '#b0a0ff', helm: 'greathelm', weapon: 'greatsword', cape: '#3a1a4a', eye: '#c0a0ff' },
    moves: [
      M('cleave', -80, 80, 3, [C('slash', 0.8, 20, 96, { lunge: 24 }), S('back', 0.5, 20, 96, { lunge: 24, rec: 0.8 })]),
      M('slam', -80, 70, 2, [S('overhead', 1.1, 28, 86, { knock: true, rec: 0.9 })]),
      M('leap', 80, 500, 1.5, [S('leap', 0.95, 26, 60, { leap: 220, knock: true, noParry: true, rec: 0.9 })], { cd: 4 }),
    ],
  },
  twinSister: {
    id: 'twinSister', name: 'Сестра Вейл', hp: 240, post: 150, speed: 1.15, move: 160, aggr: 0.6, rest: [0.6, 1.2], evade: 0.35, flinch: false,
    enrage: { speed: 1.2, aggr: 0.2, aura: '#ff4040' },
    look: { armor: '#4a4a56', cloth: '#3a1a4a', skin: '#c0a090', trim: '#b0a0ff', helm: 'mask', weapon: 'dagger', dual: true, cape: '#3a1a4a', eye: '#c0a0ff' },
    moves: [
      M('flurry', -60, 50, 3, [C('slash', 0.42, 9, 52, { lunge: 16 }), C('back', 0.22, 9, 52, { lunge: 14 }), S('thrust', 0.32, 12, 58, { lunge: 30, rec: 0.55 })]),
      M('knives', 140, 600, 2, [S('throw', 0.5, 0, 0, { proj: { kind: 'knife', speed: 660, dmg: 9, count: 3, spread: 0.12, r: 6 }, rec: 0.5 })], { cd: 2 }),
      M('behind', -60, 500, 1.5, [S('thrust', 0.6, 14, 58, { teleport: 'behind', lunge: 20, rec: 0.6 })], { cd: 4 }),
    ],
  },
};

// Список бойцов для боя с противником пути
export function fightersFor(def) {
  if (def.group) return def.group.map((id) => Object.assign({ theme: def.theme }, EXTRA[id]));
  return [def];
}
