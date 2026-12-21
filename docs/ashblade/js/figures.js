// Фигуры, вид сверху: позы, люди, звери, оружие.
// Рисуем в локальной системе бойца: +x — вперёд (куда смотрит), +y — вправо. Углы рук и оружия — от «вперёд»,
// положительные — к правой руке. s — масштаб (1 — герой).
import { lerp, shade, clamp } from './util.js';

// tw — поворот плеч, a/ext — правая рука (угол, вытянутость 0..1), w — угол оружия, lift — оружие поднято над головой,
// b/bext — левая рука, lean — наклон вперёд (смещение), crouch — присед, lie — лежит, kick — удар ногой, sq — сжат (кувырок)
export const STANCE = { tw: 0.15, a: 0.55, ext: 0.45, w: 0.3, lift: 0, b: -0.7, bext: 0.3, lean: 0, crouch: 0, lie: 0, kick: 0, sq: 0 };

export const ANIMS = {
  slash: { wind: { tw: -0.7, a: 1.7, ext: 0.6, w: 2.4 }, strike: { tw: 0.6, a: -0.7, ext: 0.95, w: -1.3, lean: 6 } },
  back: { wind: { tw: 0.6, a: -0.9, ext: 0.5, w: -2.0 }, strike: { tw: -0.5, a: 1.0, ext: 0.95, w: 1.5, lean: 6 } },
  thrust: { wind: { tw: -0.5, a: 0.9, ext: 0.05, w: 0.05, lean: -4 }, strike: { tw: 0.3, a: 0.05, ext: 1, w: 0, lean: 12 } },
  overhead: { wind: { tw: -0.2, a: 0.3, ext: 0.3, w: 3.0, lift: 1, lean: -4, b: 0.2, bext: 0.3 }, strike: { tw: 0.1, a: 0.05, ext: 1, w: 0, lift: 0, lean: 11, b: 0, bext: 0.9 } },
  sweep: { wind: { tw: -0.9, a: 2.0, ext: 0.85, w: 2.8, crouch: 0.25 }, strike: { tw: 0.8, a: -1.5, ext: 0.95, w: -2.3, crouch: 0.25, lean: 4 } },
  upper: { wind: { tw: 0.4, a: 0.7, ext: 0.5, w: 0.8, crouch: 0.3 }, strike: { tw: -0.2, a: 0.1, ext: 0.8, w: 0.1, lift: 0.7 } },
  cast: { wind: { b: -0.25, bext: 0.15, tw: 0.4, a: 0.9, ext: 0.3 }, strike: { b: 0, bext: 1, tw: -0.3, lean: 5 } },
  throw: { wind: { a: 2.1, ext: 0.5, tw: -0.6 }, strike: { a: 0.1, ext: 1, tw: 0.4, lean: 6 } },
  bow: { wind: { b: 0, bext: 1, a: 0.12, ext: 0.05, w: 0, tw: -0.25 }, strike: { b: 0, bext: 1, a: 0.12, ext: 0.65, w: 0, tw: -0.2 } },
  grab: { wind: { a: 0.6, ext: 0.6, b: -0.6, bext: 0.6, lean: -5, w: 1.4 }, strike: { a: 0.15, ext: 1, b: -0.15, bext: 1, lean: 14, w: 1.2 } },
  kick: { wind: { lean: -5, crouch: 0.1, kick: 0.2 }, strike: { lean: 8, kick: 1 } },
  bash: { wind: { b: -1.0, bext: 0.3, tw: 0.4 }, strike: { b: -0.1, bext: 1, lean: 12, tw: -0.4 } },
  stomp: { wind: { lift: 0.7, a: 0.3, ext: 0.5, b: -0.3, bext: 0.5, crouch: -0.2, w: 3.0 }, strike: { lift: 0, crouch: 0.3, a: 0.2, ext: 1, b: -0.2, bext: 1, w: 0.1 } },
  roar: { wind: { crouch: 0.2 }, strike: { crouch: -0.15, a: 1.3, b: -1.3, ext: 0.85, bext: 0.85, w: 1.5 } },
  leap: { wind: { lift: 1, w: 3.0, a: 0.25, ext: 0.3 }, strike: { tw: 0.1, a: 0.05, ext: 1, w: 0, lift: 0, lean: 11 } },
};
ANIMS.l1 = ANIMS.slash;
ANIMS.l2 = ANIMS.back;
ANIMS.l3 = ANIMS.thrust;
ANIMS.heavy = ANIMS.overhead;

export const POSES = {
  stagger: { tw: -0.4, a: 1.2, ext: 0.2, w: 1.8, b: -1.3, lean: -9 },
  parried: { tw: -0.6, a: 1.8, ext: 0.5, w: 2.7, b: -1.2, lean: -11 },
  broken: { crouch: 0.45, a: 0.7, ext: 0.2, w: 1.0, b: -0.6, lean: 5 },
  block: { tw: 0.55, a: -0.15, ext: 0.55, w: -1.25, b: -0.3, bext: 0.5 },
  parry: { tw: 0.7, a: -0.35, ext: 0.85, w: -1.0, lean: 5 },
  heal: { b: -0.05, bext: 0.05, tw: -0.25, a: 0.8, ext: 0.3 },
  jump: { crouch: -0.2, a: 0.8, ext: 0.4, b: -0.8, bext: 0.4 },
  hurt: { lean: -9, tw: -0.35, a: 1.0, b: -1.1 },
  roll: { crouch: 0.45, sq: 1, a: 0.3, ext: 0.1, b: -0.3, bext: 0.1, w: 0.2 },
  down: { lie: 1, a: 1.6, ext: 0.8, b: -1.6, bext: 0.8, w: 1.6 },
  guardbreak: { tw: -0.6, a: 1.4, ext: 0.4, w: 2.2, b: -1.4, lean: -12 },
};

export function mergePose(base, over) {
  return Object.assign({}, base, over);
}

export function lerpPose(a, b, t) {
  const o = {};
  for (const k in STANCE) o[k] = lerp(a[k] ?? STANCE[k], b[k] ?? STANCE[k], t);
  return o;
}

const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

// ---------------------------------------------------------------- Человек
export function drawHuman(ctx, P, look, o) {
  const s = o.s || 1;
  const bulk = look.bulk || 1;
  const t = o.t || 0;
  const k = 1 - P.crouch * 0.12;
  const armor = look.armor || '#777', cloth = look.cloth || '#555', trim = look.trim || '#a08040';
  const skin = look.skin || '#b39a86';
  const limbW = 6.5 * s * bulk;
  const armLen = 22 * s;
  const lie = P.lie;
  ctx.save();
  ctx.scale(k, k);
  if (P.sq) ctx.scale(1 - P.sq * 0.25, 1 + P.sq * 0.05);
  const lean = P.lean * s;
  const bodyX = lerp(lean * 0.3, -14 * s, lie);
  const tw = P.tw * (1 - lie);

  // плащ
  if (look.cape && !lie) {
    const vy = clamp(o.vy || 0, -1, 1), vx = clamp(o.vx || 0, -1, 1);
    const len = (24 + Math.abs(vx) * 8) * s + Math.sin(t * 2.4) * 2 * s;
    const sway = -vy * 10 * s + Math.sin(t * 1.7) * 2.5 * s;
    ctx.fillStyle = look.cape;
    ctx.beginPath();
    const [l1x, l1y] = rot(-4 * s, -14 * s * bulk, tw * 0.6);
    const [r1x, r1y] = rot(-4 * s, 14 * s * bulk, tw * 0.6);
    ctx.moveTo(bodyX + l1x, l1y);
    ctx.quadraticCurveTo(bodyX - len * 0.6, -18 * s * bulk + sway * 0.5, bodyX - len, -12 * s * bulk + sway);
    ctx.lineTo(bodyX - len - 3 * s, sway * 1.1);
    ctx.lineTo(bodyX - len, 12 * s * bulk + sway);
    ctx.quadraticCurveTo(bodyX - len * 0.6, 18 * s * bulk + sway * 0.5, bodyX + r1x, r1y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = shade(look.cape, -0.35);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // ноги
  if (!look.robe) {
    const ph = o.walk || 0;
    const stride = (o.moving ? Math.sin(ph) * 9 : 0) * s;
    const feet = lie
      ? [[bodyX + 20 * s, -6 * s], [bodyX + 22 * s, 7 * s]]
      : [[stride + 2 * s + P.kick * 22 * s, 7 * s * bulk], [-stride - 2 * s, -7 * s * bulk]];
    ctx.fillStyle = shade(armor, -0.45);
    for (const [fx, fy] of feet) {
      ctx.beginPath();
      ctx.ellipse(fx, fy, 6 * s, 4 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // балахон: рваный край
    ctx.fillStyle = shade(cloth, -0.15);
    ctx.beginPath();
    const n = 14;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const rr = (19 + (i % 2 ? 3 : -1) + Math.sin(t * 3 + i) * 1.5) * s * bulk;
      const px = Math.cos(a) * rr * 0.9 - 3 * s, py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  const shoulderL = rot(0, -13 * s * bulk, tw);
  const shoulderR = rot(0, 13 * s * bulk, tw);
  shoulderL[0] += bodyX; shoulderR[0] += bodyX;
  const reach = (e) => armLen * (0.45 + 0.55 * e);
  const handR = [shoulderR[0] + Math.cos(P.a) * reach(P.ext), shoulderR[1] + Math.sin(P.a) * reach(P.ext)];
  // двуручное: левая кисть на рукояти чуть ниже правой
  const handL = o.twoHand
    ? [handR[0] - Math.cos(P.w) * 9 * s * (1 - P.lift * 0.5), handR[1] - Math.sin(P.w) * 9 * s * (1 - P.lift * 0.5)]
    : [shoulderL[0] + Math.cos(P.b) * reach(P.bext), shoulderL[1] + Math.sin(P.b) * reach(P.bext)];
  const arm = (from, to, color) => {
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineWidth = limbW;
    ctx.beginPath(); ctx.moveTo(from[0], from[1]); ctx.lineTo(to[0], to[1]); ctx.stroke();
  };

  // оружие сзади (направлено назад) — рисуем под телом
  const weaponBehind = Math.abs(P.w) > 2.1 && P.lift < 0.5;
  let tip = null;
  if (weaponBehind && !o.noWeapon && look.weapon !== 'bow') tip = drawWeapon(ctx, look, handR, P.w, s, P.lift, t);

  // левая рука
  arm(shoulderL, handL, shade(armor, -0.2));
  if (look.weapon === 'bow') drawBow(ctx, handL, P.b, s, handR, o.nocked);
  else if (look.shield) drawShield(ctx, look, handL, P.b, s);
  else if (look.dual && !o.noWeapon) drawWeapon(ctx, look, handL, P.b + (P.w - P.a) * 0.6, s, P.lift, t);
  ctx.fillStyle = look.stone ? shade(armor, 0.1) : shade(skin, -0.15);
  ctx.beginPath(); ctx.arc(handL[0], handL[1], limbW * (look.weapon === 'fist' ? 0.95 : 0.5), 0, Math.PI * 2); ctx.fill();

  // туловище
  ctx.save();
  ctx.translate(bodyX, 0);
  ctx.rotate(tw);
  const rx = lerp(10 * s, 22 * s, lie) * (look.robe ? 1.05 : 1), ry = 16 * s * bulk;
  const g = ctx.createLinearGradient(-rx, -ry, rx, ry);
  g.addColorStop(0, shade(armor, 0.22));
  g.addColorStop(1, shade(armor, -0.25));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = shade(armor, -0.45);
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.strokeStyle = trim;
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.55, ry * 0.72, 0, -Math.PI * 0.75, Math.PI * 0.75);
  ctx.stroke();
  ctx.fillStyle = shade(cloth, 0);
  ctx.beginPath();
  ctx.ellipse(-rx * 0.25, 0, rx * 0.45, ry * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  for (const sh of [shoulderL, shoulderR]) {
    ctx.fillStyle = shade(armor, 0.08);
    ctx.beginPath(); ctx.arc(sh[0], sh[1], 6.5 * s * bulk, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = shade(armor, -0.45); ctx.lineWidth = 1; ctx.stroke();
  }

  // правая рука
  arm(shoulderR, handR, armor);

  // голова
  const head = lie ? [bodyX - 24 * s, 0] : [bodyX + 2 * s + lean * 0.25, 0];
  drawHead(ctx, look, head, 8.5 * s, tw * 0.5, t, s);

  // оружие сверху
  if (!weaponBehind && !o.noWeapon && look.weapon !== 'bow') tip = drawWeapon(ctx, look, handR, P.w, s, P.lift, t);
  if (look.weapon === 'bow') tip = handL;
  ctx.fillStyle = look.stone ? shade(armor, 0.1) : shade(skin, -0.1);
  ctx.beginPath(); ctx.arc(handR[0], handR[1], limbW * (look.weapon === 'fist' ? 1.05 : 0.52), 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  return { hand: [handR[0] * k, handR[1] * k], tip: tip ? [tip[0] * k, tip[1] * k] : null, handL: [handL[0] * k, handL[1] * k] };
}

function drawHead(ctx, look, c, r, tw, t, s) {
  const [x, y] = c;
  const armor = look.armor || '#777', trim = look.trim || '#a08040', skin = look.skin || '#b39a86';
  const eye = look.eye || '#ffd080';
  const eyes = (dx = 0.55, spread = 0.38, rr = 0.14) => {
    ctx.fillStyle = eye;
    ctx.shadowColor = eye; ctx.shadowBlur = 6;
    for (const sy of [-1, 1]) {
      ctx.beginPath(); ctx.arc(x + r * dx, y + sy * r * spread, r * rr, 0, Math.PI * 2); ctx.fill();
    }
    ctx.shadowBlur = 0;
  };
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tw);
  ctx.translate(-x, -y);
  switch (look.helm) {
    case 'hood':
    case 'void': {
      ctx.fillStyle = look.helm === 'void' ? '#18122a' : shade(look.cloth || '#555', -0.12);
      ctx.beginPath();
      ctx.moveTo(x + r * 1.0, y);
      ctx.quadraticCurveTo(x + r * 0.9, y - r * 1.2, x - r * 0.6, y - r * 1.0);
      ctx.quadraticCurveTo(x - r * 2.0, y, x - r * 0.6, y + r * 1.0);
      ctx.quadraticCurveTo(x + r * 0.9, y + r * 1.2, x + r * 1.0, y);
      ctx.fill();
      ctx.strokeStyle = shade(look.cloth || '#555', -0.4); ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#0a0808';
      ctx.beginPath(); ctx.ellipse(x + r * 0.55, y, r * 0.4, r * 0.62, 0, 0, Math.PI * 2); ctx.fill();
      eyes(0.62, 0.26, 0.12);
      break;
    }
    case 'witch': {
      ctx.fillStyle = shade(look.cloth || '#333', -0.25);
      ctx.beginPath(); ctx.arc(x, y, r * 1.9, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = shade(look.cloth || '#333', 0.1); ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = shade(look.cloth || '#333', -0.05);
      ctx.beginPath(); ctx.moveTo(x - r * 0.8, y - r * 0.7); ctx.lineTo(x - r * 2.2, y + r * 0.2); ctx.lineTo(x - r * 0.2, y + r * 0.8); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(x - r * 0.3, y, r * 0.8, 0, Math.PI * 2); ctx.fill();
      eyes(1.05, 0.35, 0.13);
      break;
    }
    case 'mask':
    case 'faceless': {
      ctx.fillStyle = shade(look.cloth || '#333', -0.2);
      ctx.beginPath(); ctx.arc(x - r * 0.15, y, r * 1.05, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = look.helm === 'faceless' ? '#f0ece6' : '#d8d0c0';
      ctx.beginPath(); ctx.ellipse(x + r * 0.45, y, r * 0.5, r * 0.85, 0, -Math.PI / 2, Math.PI / 2); ctx.fill();
      if (look.helm === 'mask') eyes(0.7, 0.35, 0.1);
      break;
    }
    case 'beak': {
      ctx.fillStyle = '#2a2620';
      ctx.beginPath(); ctx.arc(x, y, r * 1.55, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c8b898';
      ctx.beginPath(); ctx.moveTo(x + r * 0.6, y - r * 0.4); ctx.lineTo(x + r * 2.5, y); ctx.lineTo(x + r * 0.6, y + r * 0.4); ctx.fill();
      ctx.fillStyle = '#3a342a';
      ctx.beginPath(); ctx.arc(x - r * 0.1, y, r * 0.75, 0, Math.PI * 2); ctx.fill();
      eyes(0.55, 0.45, 0.17);
      break;
    }
    case 'executioner': {
      ctx.fillStyle = '#2a1414';
      ctx.beginPath(); ctx.moveTo(x + r * 1.1, y); ctx.lineTo(x - r * 0.4, y - r * 1.05); ctx.lineTo(x - r * 1.6, y); ctx.lineTo(x - r * 0.4, y + r * 1.05); ctx.closePath(); ctx.fill();
      eyes(0.55, 0.35, 0.13);
      break;
    }
    case 'stone': {
      ctx.fillStyle = shade(armor, 0.1);
      ctx.beginPath();
      ctx.moveTo(x + r * 1.0, y - r * 0.8); ctx.lineTo(x + r * 1.1, y + r * 0.8); ctx.lineTo(x - r * 0.9, y + r * 1.0); ctx.lineTo(x - r * 1.1, y - r * 0.9);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = shade(armor, -0.4); ctx.lineWidth = 1.5; ctx.stroke();
      eyes(0.75, 0.4, 0.17);
      break;
    }
    case 'crown':
    case 'halo':
    case 'none': {
      ctx.fillStyle = look.hair || shade(skin, -0.55);
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = skin;
      ctx.beginPath(); ctx.ellipse(x + r * 0.45, y, r * 0.5, r * 0.75, 0, -Math.PI / 2, Math.PI / 2); ctx.fill();
      eyes(0.75, 0.32, 0.12);
      if (look.helm === 'crown') {
        ctx.strokeStyle = trim; ctx.lineWidth = 2.5 * s;
        ctx.beginPath(); ctx.arc(x, y, r * 0.85, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = trim;
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95, 1.8 * s, 0, Math.PI * 2); ctx.fill();
        }
      }
      if (look.helm === 'halo') {
        ctx.strokeStyle = look.glow || '#ffd080';
        ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 14;
        ctx.lineWidth = 3 * s;
        ctx.beginPath(); ctx.arc(x, y, r * 1.6, 0, Math.PI * 2); ctx.stroke();
        ctx.shadowBlur = 0;
      }
      break;
    }
    default: { // шлемы: helm, hero, greathelm, kettle, dragon, horns
      if (look.helm === 'kettle') {
        ctx.fillStyle = shade(armor, 0.05);
        ctx.beginPath(); ctx.arc(x, y, r * 1.55, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = shade(armor, -0.4); ctx.lineWidth = 1; ctx.stroke();
      }
      const base = look.helm === 'hero' ? '#a6a8b2' : shade(armor, 0.15);
      const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r * 1.1);
      g.addColorStop(0, shade(base, 0.35));
      g.addColorStop(1, shade(base, -0.25));
      ctx.fillStyle = g;
      ctx.beginPath();
      if (look.helm === 'greathelm') {
        if (ctx.roundRect) ctx.roundRect(x - r * 1.0, y - r * 1.0, r * 2.0, r * 2.0, r * 0.45);
        else ctx.rect(x - r, y - r, r * 2, r * 2);
      } else ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = shade(base, -0.5); ctx.lineWidth = 1.2; ctx.stroke();
      ctx.strokeStyle = look.helm === 'hero' ? '#c04030' : trim;
      ctx.lineWidth = (look.helm === 'hero' ? 3.5 : 1.8) * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + r * 0.7, y);
      if (look.helm === 'hero') ctx.quadraticCurveTo(x - r * 0.8, y + Math.sin(t * 3) * r * 0.25, x - r * 2.2, y + Math.sin(t * 3 + 1) * r * 0.5);
      else ctx.lineTo(x - r * 0.8, y);
      ctx.stroke();
      ctx.strokeStyle = '#100c0a'; ctx.lineWidth = 2 * s;
      ctx.beginPath(); ctx.arc(x, y, r * 0.8, -0.6, 0.6); ctx.stroke();
      eyes(0.82, 0.25, 0.09);
      if (look.helm === 'horns' || look.helm === 'dragon') {
        ctx.fillStyle = look.helm === 'dragon' ? trim : '#d8d0c0';
        for (const sy of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(x + r * 0.1, y + sy * r * 0.7);
          ctx.quadraticCurveTo(x + r * 0.4, y + sy * r * 2.0, x - r * 0.9, y + sy * r * 2.2);
          ctx.quadraticCurveTo(x - r * 0.2, y + sy * r * 1.3, x - r * 0.5, y + sy * r * 0.7);
          ctx.fill();
        }
      }
    }
  }
  ctx.restore();
}

function drawShield(ctx, look, hand, b, s) {
  ctx.save();
  ctx.translate(hand[0], hand[1]);
  ctx.rotate(b);
  ctx.fillStyle = shade(look.armor || '#777', -0.05);
  ctx.strokeStyle = look.trim || '#a08040';
  ctx.lineWidth = 2.5 * s;
  ctx.beginPath();
  const w = look.shield === 'kite' ? 15 : 13;
  ctx.ellipse(3 * s, 0, 4.5 * s, w * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = look.trim || '#a08040';
  ctx.beginPath(); ctx.arc(5 * s, 0, 2.5 * s, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawBow(ctx, hand, b, s, pull, nocked) {
  const nx = -Math.sin(b), ny = Math.cos(b);
  const len = 24 * s;
  const fx = Math.cos(b), fy = Math.sin(b);
  ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = 3 * s; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hand[0] + nx * len - fx * 4 * s, hand[1] + ny * len - fy * 4 * s);
  ctx.quadraticCurveTo(hand[0] + fx * 10 * s, hand[1] + fy * 10 * s, hand[0] - nx * len - fx * 4 * s, hand[1] - ny * len - fy * 4 * s);
  ctx.stroke();
  ctx.strokeStyle = '#ddd'; ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(hand[0] + nx * len - fx * 4 * s, hand[1] + ny * len - fy * 4 * s);
  ctx.lineTo(pull[0], pull[1]);
  ctx.lineTo(hand[0] - nx * len - fx * 4 * s, hand[1] - ny * len - fy * 4 * s);
  ctx.stroke();
  if (nocked) {
    ctx.strokeStyle = '#c8b090'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(pull[0], pull[1]); ctx.lineTo(hand[0] + fx * 12 * s, hand[1] + fy * 12 * s); ctx.stroke();
  }
}

const BLADE = '#d2d7df';

// Оружие от кисти по направлению ang; поднятое (lift) выглядит короче. Возвращает острие.
export function drawWeapon(ctx, look, hand, ang, s, lift, t) {
  const kind = look.weapon || 'sword';
  const f = 1 - lift * 0.55;
  const dx = Math.cos(ang), dy = Math.sin(ang);
  const nx = -dy, ny = dx;
  const at = (d) => [hand[0] + dx * d * f, hand[1] + dy * d * f];
  const line = (a, b, w, c) => {
    ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  };
  const wide = 1 + lift * 0.25;
  const blade = (from, len, w) => {
    w *= wide;
    const p0 = at(from), p1 = at(from + len), pt = at(from + len + w * 1.2);
    ctx.fillStyle = BLADE;
    ctx.beginPath();
    ctx.moveTo(p0[0] + nx * w / 2, p0[1] + ny * w / 2);
    ctx.lineTo(p1[0] + nx * w / 2, p1[1] + ny * w / 2);
    ctx.lineTo(pt[0], pt[1]);
    ctx.lineTo(p1[0] - nx * w / 2, p1[1] - ny * w / 2);
    ctx.lineTo(p0[0] - nx * w / 2, p0[1] - ny * w / 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#7a808a'; ctx.lineWidth = 0.8; ctx.stroke();
    line(p0, p1, 1, '#ffffffaa');
    return pt;
  };
  const guard = (d, w, c) => {
    const p = at(d);
    line([p[0] + nx * w, p[1] + ny * w], [p[0] - nx * w, p[1] - ny * w], 3.2 * s, c);
  };
  const trim = look.trim || '#a08040';
  let tip;
  switch (kind) {
    case 'sword':
      line(at(-5 * s), at(4 * s), 3.2 * s, '#3a2a20');
      guard(5 * s, 7 * s, trim);
      tip = blade(6 * s, 42 * s, 4.5 * s);
      break;
    case 'greatsword':
      line(at(-10 * s), at(5 * s), 3.8 * s, '#3a2a20');
      guard(6 * s, 11 * s, trim);
      tip = blade(7 * s, 64 * s, 7 * s);
      break;
    case 'rapier':
      line(at(-4 * s), at(3 * s), 2.6 * s, '#3a2a20');
      ctx.strokeStyle = trim; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(at(3 * s)[0], at(3 * s)[1], 4.5 * s, 0, Math.PI * 2); ctx.stroke();
      tip = blade(5 * s, 60 * s, 2.2 * s);
      break;
    case 'dagger':
      line(at(-3 * s), at(3 * s), 2.6 * s, '#3a2a20');
      guard(3 * s, 4 * s, trim);
      tip = blade(4 * s, 20 * s, 3.6 * s);
      break;
    case 'spear':
      line(at(-34 * s), at(80 * s), 3.2 * s, '#5a4028');
      tip = blade(78 * s, 14 * s, 6 * s);
      break;
    case 'scythe': {
      line(at(-26 * s), at(76 * s), 3.2 * s, '#3a2c20');
      const top = at(76 * s);
      ctx.fillStyle = BLADE;
      ctx.beginPath();
      ctx.moveTo(top[0], top[1]);
      ctx.quadraticCurveTo(top[0] + nx * 30 * s + dx * 8 * s, top[1] + ny * 30 * s + dy * 8 * s, top[0] + nx * 48 * s - dx * 16 * s, top[1] + ny * 48 * s - dy * 16 * s);
      ctx.quadraticCurveTo(top[0] + nx * 26 * s, top[1] + ny * 26 * s, top[0] - dx * 6 * s, top[1] - dy * 6 * s);
      ctx.closePath();
      ctx.fill();
      tip = [top[0] + nx * 48 * s - dx * 16 * s, top[1] + ny * 48 * s - dy * 16 * s];
      break;
    }
    case 'axe': {
      line(at(-8 * s), at(54 * s), 3.6 * s, '#4a3424');
      const p = at(48 * s);
      ctx.fillStyle = '#9aa0a8';
      ctx.beginPath();
      ctx.moveTo(p[0] - dx * 9 * s, p[1] - dy * 9 * s);
      ctx.quadraticCurveTo(p[0] + nx * 22 * s, p[1] + ny * 22 * s, p[0] + nx * 18 * s + dx * 14 * s, p[1] + ny * 18 * s + dy * 14 * s);
      ctx.lineTo(p[0] + dx * 8 * s, p[1] + dy * 8 * s);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#5a6068'; ctx.lineWidth = 1; ctx.stroke();
      tip = [p[0] + nx * 20 * s, p[1] + ny * 20 * s];
      break;
    }
    case 'club': {
      ctx.strokeStyle = '#5a4430'; ctx.lineCap = 'round';
      ctx.lineWidth = 5 * s; ctx.beginPath(); ctx.moveTo(...at(-3 * s)); ctx.lineTo(...at(24 * s)); ctx.stroke();
      ctx.lineWidth = 11 * s * wide; ctx.beginPath(); ctx.moveTo(...at(24 * s)); ctx.lineTo(...at(52 * s)); ctx.stroke();
      ctx.fillStyle = '#c0b8a8';
      for (let i = 0; i < 5; i++) {
        const q = at((28 + i * 6) * s);
        const o = (i % 2 ? 5 : -5) * s;
        ctx.beginPath(); ctx.arc(q[0] + nx * o, q[1] + ny * o, 1.8 * s, 0, Math.PI * 2); ctx.fill();
      }
      tip = at(54 * s);
      break;
    }
    case 'staff': {
      line(at(-24 * s), at(62 * s), 3.2 * s, '#4a3828');
      const p = at(66 * s);
      const c = look.orb || look.trim || '#ffd080';
      ctx.fillStyle = c;
      ctx.shadowColor = c; ctx.shadowBlur = 16;
      ctx.beginPath(); ctx.arc(p[0], p[1], (5 + Math.sin((t || 0) * 6) * 0.6) * s, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      tip = p;
      break;
    }
    case 'fist':
    default:
      tip = hand;
  }
  return tip;
}

// ---------------------------------------------------------------- Звери
// lunge — бросок головой, jaw — пасть, paw — правая лапа вперёд, tail — взмах хвоста, crouch — присел, stretch — вытянулся
export const BEAST_STANCE = { lunge: 0, jaw: 0.1, paw: 0, tail: 0, crouch: 0, stretch: 0, hd: 0 };
export const BEAST_ANIMS = {
  bite: { wind: { crouch: 0.3, lunge: -0.25, jaw: 0.2 }, strike: { lunge: 1, jaw: 1, stretch: 0.2 } },
  swipe: { wind: { paw: -0.6, hd: -0.3, jaw: 0.4 }, strike: { paw: 1, hd: 0.3, jaw: 0.6, lunge: 0.3 } },
  pounce: { wind: { crouch: 0.55, jaw: 0.3, lunge: -0.3 }, strike: { stretch: 1, jaw: 1, lunge: 0.6 } },
  tail: { wind: { tail: -1.2, crouch: 0.2, hd: 0.4 }, strike: { tail: 2.6, crouch: 0.3, hd: -0.4 } },
  roar: { wind: { crouch: 0.25, lunge: -0.3 }, strike: { jaw: 1.2, lunge: 0.3, crouch: -0.2 } },
};
export const BEAST_POSES = {
  stagger: { lunge: -0.6, jaw: 0.6, hd: 0.4 },
  parried: { lunge: -0.8, jaw: 0.5, hd: -0.4 },
  broken: { crouch: 0.7, jaw: 0.4, hd: 0.5, lunge: -0.2 },
};

export function lerpBeast(a, b, t) {
  const o = {};
  for (const k in BEAST_STANCE) o[k] = lerp(a[k] ?? BEAST_STANCE[k], b[k] ?? BEAST_STANCE[k], t);
  return o;
}

export function drawBeast(ctx, P, look, o) {
  const R = o.R;
  const t = o.t || 0;
  const fur = look.fur || '#5a4a3c', belly = look.belly || '#8a7058';
  const L = R * 1.15 * (1 + P.stretch * 0.25), W = R * 0.62 * (1 - P.crouch * 0.1);
  const gait = o.gait || 0;
  ctx.save();
  const k = 1 - P.crouch * 0.08;
  ctx.scale(k, k);
  // хвост
  const ta = Math.PI + P.tail * 0.8 + Math.sin(t * 3) * 0.2;
  ctx.strokeStyle = shade(fur, -0.25);
  ctx.lineCap = 'round';
  ctx.lineWidth = R * 0.22;
  ctx.beginPath();
  ctx.moveTo(-L * 0.85, 0);
  const tx1 = -L * 0.85 + Math.cos(ta) * R * 0.6, ty1 = Math.sin(ta) * R * 0.6;
  const tx2 = tx1 + Math.cos(ta + Math.sin(t * 3) * 0.6) * R * 0.7, ty2 = ty1 + Math.sin(ta + Math.sin(t * 3) * 0.6) * R * 0.7;
  ctx.quadraticCurveTo(tx1, ty1, tx2, ty2);
  ctx.stroke();
  ctx.lineWidth = R * 0.12;
  ctx.strokeStyle = shade(fur, -0.4);
  ctx.stroke();
  // лапы
  const paw = (x, y, ph, extra = 0) => {
    const st = o.moving ? Math.sin(gait + ph) * R * 0.35 : 0;
    ctx.fillStyle = shade(fur, -0.35);
    ctx.beginPath(); ctx.ellipse(x + st + extra, y, R * 0.24, R * 0.16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8e0d0';
    for (const d of [-1, 0, 1]) { ctx.beginPath(); ctx.arc(x + st + extra + R * 0.24, y + d * R * 0.08, R * 0.035, 0, Math.PI * 2); ctx.fill(); }
  };
  const legX = L * 0.55, legY = W * 0.95;
  paw(legX, legY, 0, P.paw * R * 0.9);
  paw(legX, -legY, Math.PI);
  paw(-legX, legY, Math.PI);
  paw(-legX, -legY, 0);
  // тело
  const g = ctx.createRadialGradient(-L * 0.2, -W * 0.3, R * 0.1, 0, 0, L);
  g.addColorStop(0, shade(fur, 0.15));
  g.addColorStop(0.7, fur);
  g.addColorStop(1, shade(belly, -0.3));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(0, 0, L, W, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = shade(fur, -0.45); ctx.lineWidth = 1.2; ctx.stroke();
  // грива по хребту
  ctx.fillStyle = shade(fur, -0.3);
  ctx.beginPath();
  ctx.moveTo(L * 0.6, 0);
  for (let i = 0; i <= 10; i++) {
    const x = lerp(L * 0.6, -L * 0.7, i / 10);
    ctx.lineTo(x, (i % 2 ? 1 : -1) * W * 0.3 * Math.sin((i / 10) * Math.PI));
  }
  ctx.closePath();
  ctx.fill();
  // голова
  const hx = L * 0.92 + P.lunge * R * 0.5;
  ctx.save();
  ctx.translate(hx, 0);
  ctx.rotate(P.hd * 0.5);
  const HL = R * 0.75, HW = R * 0.42;
  const jaw = P.jaw * 0.35;
  if (jaw > 0.05) {
    ctx.fillStyle = '#5a1010';
    ctx.beginPath(); ctx.moveTo(HL * 0.2, 0); ctx.lineTo(HL * 1.05, -HW * jaw * 1.6); ctx.lineTo(HL * 1.05, HW * jaw * 1.6); ctx.closePath(); ctx.fill();
  }
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.rotate(side * jaw);
    ctx.fillStyle = shade(fur, side < 0 ? 0.05 : -0.05);
    ctx.beginPath();
    ctx.moveTo(-HL * 0.25, side * HW);
    ctx.quadraticCurveTo(HL * 0.5, side * HW * 1.05, HL * 1.05, side * HW * 0.15);
    ctx.lineTo(HL * 1.05, 0);
    ctx.lineTo(-HL * 0.25, 0);
    ctx.closePath();
    ctx.fill();
    if (jaw > 0.05) {
      ctx.fillStyle = '#e8e0d0';
      for (let i = 0; i < 4; i++) {
        const x = HL * (0.4 + i * 0.17);
        ctx.beginPath(); ctx.moveTo(x, side * HW * 0.15); ctx.lineTo(x + HL * 0.05, -side * HW * 0.05); ctx.lineTo(x + HL * 0.1, side * HW * 0.15); ctx.fill();
      }
    }
    ctx.restore();
  }
  ctx.fillStyle = shade(fur, -0.35);
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(-HL * 0.1, side * HW * 0.6); ctx.lineTo(-HL * 0.55, side * HW * 1.2); ctx.lineTo(HL * 0.1, side * HW * 0.95); ctx.fill();
  }
  if (look.horns) {
    ctx.strokeStyle = '#d8ccb0'; ctx.lineWidth = R * 0.1;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(0, side * HW * 0.7); ctx.quadraticCurveTo(-HL * 0.2, side * HW * 2.2, -HL * 0.9, side * HW * 1.9); ctx.stroke();
    }
  }
  ctx.fillStyle = look.eye || '#ffd040';
  ctx.shadowColor = look.eye || '#ffd040'; ctx.shadowBlur = 8;
  for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(HL * 0.45, side * HW * 0.55, R * 0.06, 0, Math.PI * 2); ctx.fill(); }
  ctx.shadowBlur = 0;
  ctx.restore();
  ctx.restore();
  return { tip: [(hx + R * 0.8) * k, 0], hand: [hx * k, 0] };
}
