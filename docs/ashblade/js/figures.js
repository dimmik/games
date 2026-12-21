// Фигуры: позы, человекоподобные бойцы, звери, оружие.
// Углы: 0 — вниз, π/2 — вперёд (по взгляду), π — вверх, −π/2 — назад. Все углы абсолютные.
import { lerp, shade, clamp } from './util.js';

export const STANCE = { tl: 0.08, hd: 0, a1: 0.35, a2: 1.25, w: 1.95, b1: -0.15, b2: 0.35, f1: 0.32, f2: 0.05, k1: -0.28, k2: -0.05, rot: 0, ry: 0 };

export const ANIMS = {
  slash: { wind: { tl: -0.08, a1: 2.5, a2: 3.1, w: 3.9, b1: 0.4, b2: 0.9, f1: 0.25, k1: -0.35 }, strike: { tl: 0.32, a1: 1.25, a2: 1.0, w: 1.15, b1: -0.4, b2: 0, f1: 0.65, f2: 0.15, k1: -0.55, k2: -0.35 } },
  back: { wind: { tl: 0.2, a1: 0.2, a2: -0.5, w: -1.2, b1: -0.3, f1: 0.5, k1: -0.4 }, strike: { tl: 0.1, a1: 1.9, a2: 2.2, w: 2.4, f1: 0.55, k1: -0.45, b1: -0.5 } },
  thrust: { wind: { tl: -0.12, a1: -0.55, a2: 1.2, w: 1.6, b1: 0.6, b2: 1.3, f1: 0.3, k1: -0.4 }, strike: { tl: 0.38, a1: 1.5, a2: 1.57, w: 1.57, b1: -0.6, b2: -0.3, f1: 0.85, f2: 0.35, k1: -0.75, k2: -0.5 } },
  overhead: { wind: { tl: -0.2, a1: 3.0, a2: 3.4, w: 3.7, b1: 2.8, b2: 3.2, f1: 0.25, k1: -0.3 }, strike: { tl: 0.55, a1: 1.0, a2: 0.75, w: 0.95, b1: 1.0, b2: 0.75, f1: 0.8, f2: 0.2, k1: -0.6, k2: -0.6 } },
  sweep: { wind: { tl: -0.05, a1: -1.0, a2: -1.3, w: -1.55, b1: 0.3, b2: 0.6, f1: 0.7, f2: -0.25, k1: -0.6, k2: -1.0 }, strike: { tl: 0.35, a1: 1.35, a2: 1.65, w: 1.85, b1: -0.7, f1: 0.9, f2: 0.0, k1: -0.8, k2: -1.2 } },
  upper: { wind: { tl: 0.25, a1: 0.6, a2: 0.2, w: 0.15, f1: 0.6, k1: -0.5, k2: -0.6 }, strike: { tl: -0.15, a1: 2.6, a2: 2.8, w: 2.9, f1: 0.3, k1: -0.3 } },
  cast: { wind: { tl: -0.15, b1: 2.6, b2: 2.9, a1: 0.5, a2: 1.4, w: 2.6 }, strike: { tl: 0.2, b1: 1.55, b2: 1.6, a1: 1.2, a2: 1.6, w: 2.2 } },
  throw: { wind: { tl: -0.2, a1: 2.9, a2: 3.5, w: 3.8, b1: 1.2, b2: 1.4 }, strike: { tl: 0.3, a1: 1.3, a2: 1.1, w: 1.2, b1: -0.4 } },
  bow: { wind: { tl: -0.05, a1: 1.57, a2: 1.57, w: 3.14, b1: 1.0, b2: 2.7 }, strike: { a1: 1.57, a2: 1.57, w: 3.14, b1: 1.4, b2: 1.8 } },
  grab: { wind: { tl: -0.1, a1: 2.0, a2: 2.4, b1: 2.1, b2: 2.5, w: 2.6 }, strike: { tl: 0.45, a1: 1.55, a2: 1.5, b1: 1.6, b2: 1.5, w: 2.0, f1: 0.8, k1: -0.7 } },
  kick: { wind: { tl: -0.15, f1: 1.3, f2: 0.3, k1: -0.1, a1: 0.2, b1: -0.3 }, strike: { tl: -0.3, f1: 1.6, f2: 1.6, k1: -0.1, k2: 0 } },
  bash: { wind: { tl: -0.1, b1: 0.2, b2: 0.6 }, strike: { tl: 0.4, b1: 1.5, b2: 1.5, f1: 0.7, k1: -0.6 } },
  stomp: { wind: { tl: -0.2, f1: 1.3, f2: 0.4, a1: 2.6, a2: 2.9, b1: 2.6, b2: 2.9, w: 3.2 }, strike: { tl: 0.4, f1: 0.6, f2: 0.1, a1: 0.9, a2: 0.6, b1: 0.9, b2: 0.6, w: 0.6 } },
  roar: { wind: { tl: 0.2, hd: 0.3 }, strike: { tl: -0.35, hd: -0.5, a1: 0.9, a2: 0.6, b1: -0.9, b2: -0.6, w: 0.8 } },
  leap: { wind: { tl: -0.25, a1: 3.0, a2: 3.4, w: 3.7, f1: 1.0, f2: -0.2, k1: 0.2, k2: -1.0 }, strike: { tl: 0.55, a1: 1.0, a2: 0.75, w: 0.95, b1: 1.0, b2: 0.75, f1: 0.8, f2: 0.2, k1: -0.6, k2: -0.6 } },
};
ANIMS.l1 = ANIMS.slash;
ANIMS.l2 = ANIMS.back;
ANIMS.l3 = ANIMS.thrust;
ANIMS.heavy = ANIMS.overhead;

export const POSES = {
  stagger: { tl: -0.4, hd: -0.35, a1: -0.4, a2: 0.1, w: 0.8, b1: -0.7, b2: -0.3, f1: 0.45, k1: -0.45 },
  parried: { tl: -0.45, hd: -0.3, a1: 2.4, a2: 2.8, w: 3.4, b1: -0.6, b2: -0.2, f1: 0.5, k1: -0.5 },
  broken: { tl: 0.6, hd: 0.5, a1: 0.3, a2: 0.2, w: 0.1, b1: 0.4, b2: 0.2, f1: 1.55, f2: 0, k1: 0.3, k2: -1.35 },
  block: { tl: 0.05, a1: 0.9, a2: 2.4, w: 2.75, b1: 0.7, b2: 1.6, f1: 0.4, k1: -0.35 },
  parry: { tl: 0.18, a1: 1.5, a2: 2.3, w: 2.55, b1: 0.3, b2: 1.0, f1: 0.5, k1: -0.45 },
  heal: { tl: 0, hd: -0.25, b1: 2.3, b2: 3.5, a1: 0.2, a2: 0.6, w: 1.2 },
  jump: { f1: 0.9, f2: 0.05, k1: -0.1, k2: -0.9, a1: 0.8, a2: 1.6, w: 2.2 },
  hurt: { tl: -0.3, hd: -0.3, a1: 0.0, a2: 0.5, w: 1.0, b1: -0.5, b2: -0.2 },
  roll: { tl: 1.3, hd: 0.6, a1: 1.6, a2: 2.6, w: 2.8, b1: 1.4, b2: 2.4, f1: 2.1, f2: 0.3, k1: 1.9, k2: 0.5 },
  down: { tl: 0, hd: -0.2, a1: 2.3, a2: 2.6, w: 2.9, b1: 2.6, b2: 2.9, f1: 0.25, f2: 0.1, k1: -0.25, k2: -0.1 },
  guardbreak: { tl: -0.5, hd: -0.4, a1: -0.5, a2: -0.2, w: 0.3, b1: -0.9, b2: -0.4, f1: 0.55, k1: -0.5 },
};

export function mergePose(base, over) {
  return Object.assign({}, base, over);
}

export function lerpPose(a, b, t) {
  const o = {};
  for (const k in STANCE) o[k] = lerp(a[k] ?? STANCE[k], b[k] ?? STANCE[k], t);
  return o;
}

const v = (ang, len, f) => [Math.sin(ang) * len * f, Math.cos(ang) * len];

// ---------------------------------------------------------------- Человек
// ctx уже сдвинут так, что (0,0) — точка на земле под бойцом; ось y вниз.
export function drawHuman(ctx, pose, look, o) {
  const H = o.H, f = o.facing;
  const bulk = look.bulk || 1;
  const thigh = 0.25 * H, shin = 0.25 * H, torso = 0.31 * H, headR = 0.085 * H;
  const upper = 0.18 * H, fore = 0.17 * H;
  const limbW = 0.075 * H * bulk;
  const P = pose;
  // высота таза — стопа ниже всего касается земли
  const legDrop = (l1, l2) => Math.cos(l1) * thigh + Math.cos(l2) * shin;
  const hipY = -Math.max(legDrop(P.f1, P.f2), legDrop(P.k1, P.k2), 0.25 * H) - (o.hover || 0) + (P.ry || 0);

  ctx.save();
  if (P.rot) {
    ctx.translate(0, hipY * 0.5);
    ctx.rotate(P.rot * f);
    ctx.translate(0, -hipY * 0.5);
  }
  const hip = [0, hipY];
  const tv = v(Math.PI + P.tl, torso, f); // от таза вверх
  const neck = [hip[0] + tv[0], hip[1] + tv[1]];
  const shoulder = [lerp(hip[0], neck[0], 0.92), lerp(hip[1], neck[1], 0.92)];

  const skin = look.skin || '#b39a86';
  const armor = look.armor || '#777';
  const cloth = look.cloth || '#555';
  const trim = look.trim || '#a08040';
  const dark = shade(armor, -0.35);

  const limb = (from, a1, l1, a2, l2, color, w1, w2) => {
    const p1 = from;
    const d1 = v(a1, l1, f);
    const p2 = [p1[0] + d1[0], p1[1] + d1[1]];
    const d2 = v(a2, l2, f);
    const p3 = [p2[0] + d2[0], p2[1] + d2[1]];
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineWidth = w1;
    ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke();
    ctx.lineWidth = w2;
    ctx.beginPath(); ctx.moveTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.stroke();
    return [p2, p3];
  };

  // плащ — за телом
  if (look.cape) {
    const sway = clamp(-(o.vx || 0) * f / 300, -0.6, 0.8) + Math.sin((o.t || 0) * 2.3) * 0.06;
    const capeLen = 0.5 * H;
    const cx = shoulder[0] - f * 4, cy = shoulder[1] + 2;
    const endA = -0.25 - sway * 0.6 + (P.tl * 0.3);
    const e = v(endA, capeLen, f);
    const m = v(endA * 0.5, capeLen * 0.55, f);
    ctx.fillStyle = look.cape;
    ctx.beginPath();
    ctx.moveTo(cx + f * 5, cy);
    ctx.quadraticCurveTo(cx + m[0] - f * 10, cy + m[1], cx + e[0] - f * 14, cy + e[1]);
    ctx.lineTo(cx + e[0] + f * 8, cy + e[1] + 4);
    ctx.quadraticCurveTo(cx + m[0] + f * 6, cy + m[1], hip[0] + f * 2, hip[1] - 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = shade(look.cape, -0.3);
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // задние конечности
  const backColor = shade(armor, -0.28);
  if (!look.robe) limb(hip, P.k1, thigh, P.k2, shin, shade(cloth, -0.3), limbW * 1.1, limbW * 0.95);
  const backHand = limb(shoulder, P.b1, upper, P.b2, fore, backColor, limbW * 0.95, limbW * 0.85)[1];
  if (look.dual && !o.noWeapon) drawWeapon(ctx, look, backHand, P.b2 + 0.6, H, f, o, true);
  if (look.shield) drawShield(ctx, look, backHand, P, H, f);

  // балахон призраков и жрецов
  if (look.robe) {
    const hem = 0.0;
    const sw = Math.sin((o.t || 0) * 3) * 4;
    ctx.fillStyle = shade(cloth, -0.1);
    ctx.beginPath();
    ctx.moveTo(hip[0] - f * 12 * bulk, hip[1] - 6);
    ctx.lineTo(hip[0] + f * 12 * bulk, hip[1] - 6);
    ctx.lineTo(f * (0.2 * H) + sw, hem);
    for (let i = 0; i <= 6; i++) {
      const x = lerp(f * 0.2 * H, -f * 0.22 * H, i / 6) + sw * (1 - i / 6);
      ctx.lineTo(x, hem - (i % 2 ? 10 : 0) - (o.hover || 0) * 0.3);
    }
    ctx.closePath();
    ctx.fill();
  }

  // торс
  const tw = 0.13 * H * bulk;
  const nx = Math.cos(P.tl), ny = -Math.sin(P.tl) * f; // нормаль к позвоночнику (вбок)
  const pts = [
    [hip[0] - nx * tw * 0.8, hip[1] - ny * tw * 0.8],
    [hip[0] + nx * tw * 0.8, hip[1] + ny * tw * 0.8],
    [neck[0] + nx * tw, neck[1] + ny * tw],
    [neck[0] - nx * tw * 1.05, neck[1] - ny * tw * 1.05],
  ];
  const grd = ctx.createLinearGradient(neck[0] - tw, neck[1], neck[0] + tw, hip[1]);
  grd.addColorStop(0, shade(armor, 0.15));
  grd.addColorStop(1, shade(armor, -0.2));
  ctx.fillStyle = grd;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < 4; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // пояс
  ctx.strokeStyle = trim;
  ctx.lineWidth = 3;
  const bx = lerp(hip[0], neck[0], 0.15), by = lerp(hip[1], neck[1], 0.15);
  ctx.beginPath();
  ctx.moveTo(bx - nx * tw * 0.85, by - ny * tw * 0.85);
  ctx.lineTo(bx + nx * tw * 0.85, by + ny * tw * 0.85);
  ctx.stroke();
  // юбка-табард
  ctx.fillStyle = cloth;
  ctx.beginPath();
  ctx.moveTo(bx - nx * tw * 0.8, by - ny * tw * 0.8);
  ctx.lineTo(bx + nx * tw * 0.8, by + ny * tw * 0.8);
  ctx.lineTo(hip[0] + f * tw * 0.7 + Math.sin(P.f1) * 6 * f, hip[1] + 0.13 * H);
  ctx.lineTo(hip[0] - f * tw * 0.6 + Math.sin(P.k1) * 6 * f, hip[1] + 0.12 * H);
  ctx.closePath();
  ctx.fill();

  // голова
  const hv = v(Math.PI + P.tl + P.hd * 0.5, headR * 1.25, f);
  const head = [neck[0] + hv[0], neck[1] + hv[1]];
  drawHead(ctx, look, head, headR, f, P, o);

  // передняя нога
  if (!look.robe) {
    const [, foot] = limb(hip, P.f1, thigh, P.f2, shin, shade(cloth, -0.1), limbW * 1.1, limbW * 0.95);
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.ellipse(foot[0] + f * 3, foot[1] - 1, limbW * 0.75, limbW * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // передняя рука с оружием
  const [, hand] = limb(shoulder, P.a1, upper, P.a2, fore, armor, limbW, limbW * 0.9);
  // наплечник
  ctx.fillStyle = shade(armor, 0.12);
  ctx.beginPath();
  ctx.ellipse(shoulder[0], shoulder[1] - limbW * 0.1, limbW * 0.9, limbW * 0.7, P.a1 * f * 0.3, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = shade(armor, -0.35);
  ctx.lineWidth = 1;
  ctx.stroke();
  let tip = null;
  if (!o.noWeapon) tip = drawWeapon(ctx, look, hand, P.w, H, f, o, false, backHand, P);
  ctx.fillStyle = look.stone ? shade(armor, 0.1) : shade(skin, -0.1);
  ctx.beginPath();
  ctx.arc(hand[0], hand[1], limbW * (look.weapon === 'fist' ? 1.0 : 0.5), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return { hand, tip, head, hipY };
}

function drawHead(ctx, look, c, r, f, P, o) {
  const [x, y] = c;
  const skin = look.skin || '#b39a86';
  const armor = look.armor || '#777';
  const trim = look.trim || '#a08040';
  const eye = look.eye || '#ffd080';
  const eyeAt = (dx, dy, rr = r * 0.16) => {
    ctx.fillStyle = eye;
    ctx.shadowColor = eye;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(x + f * dx, y + dy, rr, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  };
  ctx.save();
  switch (look.helm) {
    case 'hood':
    case 'void': {
      ctx.fillStyle = look.helm === 'void' ? '#141020' : shade(look.cloth || '#555', -0.15);
      ctx.beginPath();
      ctx.moveTo(x - f * r * 1.2, y + r * 1.1);
      ctx.quadraticCurveTo(x - f * r * 1.4, y - r * 1.2, x - f * r * 0.2, y - r * 1.6);
      ctx.quadraticCurveTo(x + f * r * 1.3, y - r * 1.0, x + f * r * 1.15, y + r * 1.0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0a0808';
      ctx.beginPath();
      ctx.ellipse(x + f * r * 0.45, y + r * 0.1, r * 0.55, r * 0.75, 0, 0, Math.PI * 2);
      ctx.fill();
      eyeAt(r * 0.55, 0, r * 0.13);
      eyeAt(r * 0.2, 0, r * 0.11);
      break;
    }
    case 'witch': {
      ctx.fillStyle = shade(skin, -0.05);
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = shade(look.cloth || '#333', -0.2);
      ctx.beginPath();
      ctx.ellipse(x, y - r * 0.6, r * 1.8, r * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x - r * 0.9, y - r * 0.7);
      ctx.quadraticCurveTo(x - f * r * 0.2, y - r * 2.5, x - f * r * 1.6, y - r * 3.2);
      ctx.lineTo(x + r * 0.9, y - r * 0.7);
      ctx.fill();
      eyeAt(r * 0.5, r * 0.05);
      break;
    }
    case 'helm':
    case 'hero':
    case 'greathelm':
    case 'kettle':
    case 'dragon':
    case 'horns': {
      ctx.fillStyle = look.helm === 'hero' ? '#a8a8b0' : shade(armor, 0.12);
      ctx.strokeStyle = shade(armor, -0.4);
      ctx.lineWidth = 1.5;
      if (look.helm === 'greathelm') {
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(x - r * 1.05, y - r * 1.15, r * 2.1, r * 2.3, r * 0.35) : ctx.rect(x - r, y - r * 1.1, r * 2, r * 2.2);
        ctx.fill(); ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(x, y, r * 1.05, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
      // смотровая щель
      ctx.fillStyle = '#100c0a';
      ctx.fillRect(x + f * r * 0.05 - (f < 0 ? r * 1.0 : 0), y - r * 0.15, r * 1.0, r * 0.22);
      eyeAt(r * 0.6, -r * 0.04, r * 0.1);
      if (look.helm === 'kettle') {
        ctx.fillStyle = shade(armor, 0.05);
        ctx.beginPath();
        ctx.ellipse(x, y - r * 0.45, r * 1.7, r * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (look.helm === 'hero') {
        // гребень
        ctx.strokeStyle = '#c04030';
        ctx.lineWidth = r * 0.45;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y - r * 0.9);
        ctx.quadraticCurveTo(x - f * r * 1.2, y - r * 1.9, x - f * r * 2.2, y - r * 1.0 + Math.sin((o.t || 0) * 4) * 2);
        ctx.stroke();
      }
      if (look.helm === 'greathelm') {
        ctx.strokeStyle = trim;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x, y - r * 1.1); ctx.lineTo(x, y + r * 1.1); ctx.stroke();
      }
      if (look.helm === 'horns' || look.helm === 'dragon') {
        ctx.fillStyle = look.helm === 'dragon' ? trim : '#d8d0c0';
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(x + s * r * 0.6, y - r * 0.6);
          ctx.quadraticCurveTo(x + s * r * 1.9, y - r * 1.0, x + s * r * 1.6 - f * r * 0.6, y - r * 2.2);
          ctx.quadraticCurveTo(x + s * r * 1.2, y - r * 1.2, x + s * r * 0.2, y - r * 0.9);
          ctx.fill();
        }
      }
      break;
    }
    case 'mask':
    case 'faceless': {
      ctx.fillStyle = shade(look.cloth || '#333', -0.2);
      ctx.beginPath(); ctx.arc(x - f * r * 0.15, y - r * 0.1, r * 1.08, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = look.helm === 'faceless' ? '#f0ece6' : '#d8d0c0';
      ctx.beginPath();
      ctx.ellipse(x + f * r * 0.35, y + r * 0.05, r * 0.7, r * 0.95, 0, 0, Math.PI * 2);
      ctx.fill();
      if (look.helm === 'mask') {
        ctx.fillStyle = '#100c0a';
        ctx.fillRect(x + f * r * 0.35 - r * 0.45, y - r * 0.15, r * 0.9, r * 0.14);
        eyeAt(r * 0.5, -r * 0.08, r * 0.08);
        ctx.strokeStyle = trim;
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(x + f * r * 0.35, y + r * 0.2); ctx.lineTo(x + f * r * 0.35, y + r * 0.8); ctx.stroke();
      }
      break;
    }
    case 'beak': {
      ctx.fillStyle = '#2a2620';
      ctx.beginPath(); ctx.arc(x, y, r * 1.05, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c8b898';
      ctx.beginPath();
      ctx.moveTo(x + f * r * 0.6, y - r * 0.2);
      ctx.quadraticCurveTo(x + f * r * 2.4, y + r * 0.4, x + f * r * 2.2, y + r * 1.0);
      ctx.lineTo(x + f * r * 0.6, y + r * 0.6);
      ctx.fill();
      ctx.fillStyle = '#2a2620';
      ctx.beginPath(); ctx.ellipse(x, y - r * 0.75, r * 1.5, r * 0.25, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(x - r * 0.8, y - r * 1.7, r * 1.6, r * 1.0);
      eyeAt(r * 0.45, -r * 0.1, r * 0.2);
      break;
    }
    case 'executioner': {
      ctx.fillStyle = '#2a1414';
      ctx.beginPath();
      ctx.moveTo(x - r * 1.1, y + r * 1.0);
      ctx.lineTo(x - r * 1.0, y - r * 0.8);
      ctx.lineTo(x - f * r * 0.2, y - r * 1.9);
      ctx.lineTo(x + r * 1.05, y - r * 0.7);
      ctx.lineTo(x + r * 1.1, y + r * 1.0);
      ctx.closePath();
      ctx.fill();
      eyeAt(r * 0.5, -r * 0.1, r * 0.14);
      eyeAt(r * 0.05, -r * 0.1, r * 0.12);
      break;
    }
    case 'stone': {
      ctx.fillStyle = shade(armor, 0.08);
      ctx.beginPath();
      ctx.moveTo(x - r * 1.1, y + r * 0.9);
      ctx.lineTo(x - r * 1.2, y - r * 0.6);
      ctx.lineTo(x - r * 0.3, y - r * 1.2);
      ctx.lineTo(x + r * 1.0, y - r * 0.9);
      ctx.lineTo(x + r * 1.2, y + r * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = shade(armor, -0.4); ctx.lineWidth = 1.5; ctx.stroke();
      eyeAt(r * 0.55, -r * 0.1, r * 0.2);
      break;
    }
    case 'crown':
    case 'halo':
    case 'none':
    default: {
      // лицо и волосы
      ctx.fillStyle = skin;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = look.hair || shade(skin, -0.55);
      ctx.beginPath(); ctx.arc(x - f * r * 0.25, y - r * 0.25, r * 0.95, Math.PI * 0.9, Math.PI * 2.05); ctx.fill();
      eyeAt(r * 0.55, -r * 0.05, r * 0.13);
      if (look.helm === 'crown') {
        ctx.fillStyle = trim;
        ctx.beginPath();
        ctx.moveTo(x - r * 0.95, y - r * 0.55);
        for (let i = 0; i <= 4; i++) {
          const px = lerp(-r * 0.95, r * 0.95, i / 4);
          ctx.lineTo(x + px, y - r * (i % 2 ? 1.0 : 1.55));
        }
        ctx.lineTo(x + r * 0.95, y - r * 0.55);
        ctx.closePath();
        ctx.fill();
      }
      if (look.helm === 'halo') {
        ctx.strokeStyle = look.glow || '#ffd080';
        ctx.shadowColor = ctx.strokeStyle;
        ctx.shadowBlur = 14;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(x - f * r * 0.1, y - r * 1.5, r * 1.2, r * 0.35, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
    }
  }
  ctx.restore();
}

function drawShield(ctx, look, hand, P, H, f) {
  ctx.save();
  ctx.translate(hand[0] + f * 4, hand[1]);
  const s = H / 104;
  ctx.fillStyle = shade(look.armor || '#777', -0.1);
  ctx.strokeStyle = look.trim || '#a08040';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  if (look.shield === 'kite') {
    ctx.moveTo(-12 * s, -20 * s);
    ctx.lineTo(12 * s, -20 * s);
    ctx.lineTo(10 * s, 6 * s);
    ctx.lineTo(0, 26 * s);
    ctx.lineTo(-10 * s, 6 * s);
    ctx.closePath();
  } else {
    ctx.ellipse(0, 0, 10 * s, 18 * s, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = look.trim || '#a08040';
  ctx.beginPath(); ctx.arc(0, 0, 3 * s, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

const BLADE = '#cfd4dc';

// Оружие в руке; возвращает точку острия
export function drawWeapon(ctx, look, hand, ang, H, f, o, second, backHand, P) {
  const s = H / 104;
  const kind = look.weapon || 'sword';
  const dir = [Math.sin(ang) * f, Math.cos(ang)];
  const at = (d) => [hand[0] + dir[0] * d, hand[1] + dir[1] * d];
  const line = (a, b, w, c) => {
    ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  };
  const blade = (from, len, w, color = BLADE, edge = '#ffffff') => {
    const p0 = at(from), p1 = at(from + len);
    const nx = -dir[1], ny = dir[0];
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(p0[0] + nx * w / 2, p0[1] + ny * w / 2);
    ctx.lineTo(p1[0] + nx * w * 0.15, p1[1] + ny * w * 0.15);
    ctx.lineTo(at(from + len + w * 0.8)[0], at(from + len + w * 0.8)[1]);
    ctx.lineTo(p1[0] - nx * w * 0.15, p1[1] - ny * w * 0.15);
    ctx.lineTo(p0[0] - nx * w / 2, p0[1] - ny * w / 2);
    ctx.closePath();
    ctx.fill();
    line(p0, at(from + len), 1, edge + '88');
    return at(from + len + w * 0.8);
  };
  const guard = (d, w, c) => {
    const p = at(d), nx = -dir[1], ny = dir[0];
    line([p[0] + nx * w, p[1] + ny * w], [p[0] - nx * w, p[1] - ny * w], 3.5 * s, c);
  };
  const trim = look.trim || '#a08040';
  let tip;
  switch (kind) {
    case 'sword':
      line(at(-6 * s), at(4 * s), 3.5 * s, '#3a2a20');
      guard(5 * s, 8 * s, trim);
      tip = blade(6 * s, 56 * s, 5.5 * s);
      break;
    case 'greatsword':
      line(at(-12 * s), at(6 * s), 4 * s, '#3a2a20');
      guard(7 * s, 12 * s, trim);
      tip = blade(8 * s, 84 * s, 9 * s);
      break;
    case 'rapier':
      line(at(-5 * s), at(4 * s), 3 * s, '#3a2a20');
      ctx.strokeStyle = trim; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(at(4 * s)[0], at(4 * s)[1], 5 * s, 0, Math.PI * 2); ctx.stroke();
      tip = blade(6 * s, 78 * s, 2.5 * s);
      break;
    case 'dagger':
      line(at(-4 * s), at(3 * s), 3 * s, '#3a2a20');
      guard(3.5 * s, 4 * s, trim);
      tip = blade(4 * s, 26 * s, 4 * s);
      break;
    case 'spear':
      line(at(-48 * s), at(100 * s), 3.5 * s, '#5a4028');
      tip = blade(98 * s, 18 * s, 7 * s);
      break;
    case 'scythe': {
      line(at(-36 * s), at(96 * s), 3.5 * s, '#3a2c20');
      const top = at(96 * s);
      const back = -1; // лезвие загибается назад-вниз
      const nx = -dir[1] * back, ny = dir[0] * back;
      ctx.fillStyle = BLADE;
      ctx.beginPath();
      ctx.moveTo(top[0], top[1]);
      ctx.quadraticCurveTo(top[0] + nx * 40 * s + dir[0] * 10 * s, top[1] + ny * 40 * s + dir[1] * 10 * s, top[0] + nx * 62 * s - dir[0] * 18 * s, top[1] + ny * 62 * s - dir[1] * 18 * s);
      ctx.quadraticCurveTo(top[0] + nx * 34 * s - dir[0] * 2 * s, top[1] + ny * 34 * s - dir[1] * 2 * s, top[0] - dir[0] * 6 * s, top[1] - dir[1] * 6 * s);
      ctx.closePath();
      ctx.fill();
      tip = [top[0] + nx * 62 * s - dir[0] * 18 * s, top[1] + ny * 62 * s - dir[1] * 18 * s];
      break;
    }
    case 'axe': {
      line(at(-10 * s), at(70 * s), 4 * s, '#4a3424');
      const p = at(62 * s);
      const nx = -dir[1], ny = dir[0];
      ctx.fillStyle = '#9aa0a8';
      ctx.beginPath();
      ctx.moveTo(p[0] - dir[0] * 10 * s, p[1] - dir[1] * 10 * s);
      ctx.quadraticCurveTo(p[0] + nx * 26 * s, p[1] + ny * 26 * s, p[0] + nx * 22 * s + dir[0] * 18 * s, p[1] + ny * 22 * s + dir[1] * 18 * s);
      ctx.lineTo(p[0] + dir[0] * 10 * s, p[1] + dir[1] * 10 * s);
      ctx.closePath();
      ctx.fill();
      tip = [p[0] + nx * 24 * s, p[1] + ny * 24 * s];
      break;
    }
    case 'club': {
      const p0 = at(-4 * s), p1 = at(66 * s);
      ctx.strokeStyle = '#5a4430'; ctx.lineCap = 'round';
      ctx.lineWidth = 6 * s; ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(at(30 * s)[0], at(30 * s)[1]); ctx.stroke();
      ctx.lineWidth = 13 * s; ctx.beginPath(); ctx.moveTo(at(30 * s)[0], at(30 * s)[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
      ctx.fillStyle = '#c0b8a8';
      for (let i = 0; i < 4; i++) {
        const q = at((38 + i * 8) * s);
        ctx.beginPath(); ctx.arc(q[0] + (i % 2 ? 6 : -6) * s * -dir[1], q[1] + (i % 2 ? 6 : -6) * s * dir[0], 2.2 * s, 0, Math.PI * 2); ctx.fill();
      }
      tip = p1;
      break;
    }
    case 'staff': {
      line(at(-34 * s), at(78 * s), 3.5 * s, '#4a3828');
      const p = at(84 * s);
      const c = look.orb || look.trim || '#ffd080';
      ctx.fillStyle = c;
      ctx.shadowColor = c; ctx.shadowBlur = 16;
      ctx.beginPath(); ctx.arc(p[0], p[1], 6 * s, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      tip = p;
      break;
    }
    case 'bow': {
      // лук перпендикулярно руке; тетива к задней руке
      const nx = -dir[1], ny = dir[0];
      const p = hand;
      const len = 40 * s;
      ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = 3.5 * s;
      ctx.beginPath();
      ctx.moveTo(p[0] + nx * len, p[1] + ny * len);
      ctx.quadraticCurveTo(p[0] + dir[0] * 20 * s, p[1] + dir[1] * 20 * s, p[0] - nx * len, p[1] - ny * len);
      ctx.stroke();
      const bh = backHand || p;
      ctx.strokeStyle = '#ddd'; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p[0] + nx * len, p[1] + ny * len);
      ctx.lineTo(bh[0], bh[1]);
      ctx.lineTo(p[0] - nx * len, p[1] - ny * len);
      ctx.stroke();
      if (o.arrowNocked) line(bh, [p[0] - dir[0] * -14 * s, p[1] - dir[1] * -14 * s], 1.5, '#c8b090');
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
export const BEAST_STANCE = { tilt: 0, hd: 0.1, jaw: 0.1, crouch: 0, stretch: 0, paw: 0, tail: 0, rot: 0 };
export const BEAST_ANIMS = {
  bite: { wind: { crouch: 0.3, hd: -0.3, jaw: 0.15, tilt: -0.1 }, strike: { stretch: 0.25, hd: 0.25, jaw: 0.95, tilt: 0.1 } },
  swipe: { wind: { paw: 2.3, tilt: -0.25, hd: -0.2, jaw: 0.4 }, strike: { paw: 0.8, tilt: 0.15, stretch: 0.12, jaw: 0.6 } },
  pounce: { wind: { crouch: 0.55, tilt: 0.1, hd: 0.1, jaw: 0.3 }, strike: { stretch: 0.45, tilt: -0.15, jaw: 1.0, paw: 1.5 } },
  tail: { wind: { tilt: 0.1, tail: -0.6, crouch: 0.2 }, strike: { tail: 2.2, crouch: 0.3, rot: 0 } },
  roar: { wind: { hd: 0.3, crouch: 0.2 }, strike: { hd: -0.7, jaw: 1.1, tilt: -0.25 } },
};
export const BEAST_POSES = {
  stagger: { tilt: -0.3, hd: -0.4, jaw: 0.6, crouch: 0.1 },
  parried: { tilt: -0.35, hd: -0.5, jaw: 0.5 },
  broken: { tilt: 0.25, hd: 0.6, jaw: 0.4, crouch: 0.6 },
};

export function lerpBeast(a, b, t) {
  const o = {};
  for (const k in BEAST_STANCE) o[k] = lerp(a[k] ?? BEAST_STANCE[k], b[k] ?? BEAST_STANCE[k], t);
  return o;
}

export function drawBeast(ctx, P, look, o) {
  const H = o.H, f = o.facing, W = o.W;
  const gait = o.gait || 0;
  const fur = look.fur || '#5a4a3c', belly = look.belly || '#8a7058';
  const legLen = 0.42 * H * (1 - P.crouch * 0.35);
  const bodyY = -legLen - 0.2 * H;
  const bodyL = W * 0.5 * (1 + P.stretch * 0.5);
  ctx.save();
  const lean = P.tilt;
  ctx.translate(0, bodyY);
  // хвост
  const tailA = -1.9 + Math.sin((o.t || 0) * 3) * 0.15 + P.tail;
  ctx.strokeStyle = shade(fur, -0.2);
  ctx.lineWidth = 0.13 * H;
  ctx.lineCap = 'round';
  const tb = [-f * bodyL * 0.95, -0.02 * H];
  ctx.beginPath();
  ctx.moveTo(tb[0], tb[1]);
  ctx.quadraticCurveTo(tb[0] + Math.sin(tailA) * f * 0.3 * H, tb[1] - 0.25 * H, tb[0] + Math.sin(tailA - 0.5) * f * 0.55 * H, tb[1] + Math.cos(tailA) * 0.4 * H);
  ctx.stroke();
  // ноги (задние слои)
  const leg = (x, phase, front, back) => {
    const sw = Math.sin(gait + phase) * 0.5;
    let a1 = sw, a2 = sw - 0.3;
    if (front && P.paw && !back) { a1 = P.paw; a2 = P.paw + 0.4; }
    if (P.stretch > 0.3) { a1 = front ? 1.2 : -1.0; a2 = a1 + (front ? 0.3 : -0.3); }
    const p0 = [x, 0.05 * H + x * Math.sin(lean) * -f * 0.5];
    const p1 = [p0[0] + Math.sin(a1) * f * legLen * 0.55, p0[1] + Math.cos(a1) * legLen * 0.55];
    const p2 = [p1[0] + Math.sin(a2) * f * legLen * 0.55, p1[1] + Math.cos(a2) * legLen * 0.55];
    ctx.strokeStyle = back ? shade(fur, -0.35) : shade(fur, -0.1);
    ctx.lineWidth = 0.1 * H;
    ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
    ctx.lineWidth = 0.075 * H;
    ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke();
    ctx.fillStyle = '#1a1410';
    ctx.beginPath(); ctx.arc(p2[0] + f * 3, p2[1], 0.045 * H, 0, Math.PI * 2); ctx.fill();
  };
  leg(f * bodyL * 0.6, Math.PI, true, true);
  leg(-f * bodyL * 0.6, 0, false, true);
  // тело
  ctx.save();
  ctx.rotate(lean * f);
  const g = ctx.createLinearGradient(0, -0.3 * H, 0, 0.25 * H);
  g.addColorStop(0, shade(fur, 0.1));
  g.addColorStop(1, belly);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, bodyL, 0.25 * H, 0, 0, Math.PI * 2);
  ctx.fill();
  // шерсть на холке
  ctx.fillStyle = shade(fur, -0.25);
  ctx.beginPath();
  ctx.moveTo(-f * bodyL * 0.8, -0.12 * H);
  for (let i = 0; i <= 8; i++) {
    const x = lerp(-bodyL * 0.8, bodyL * 0.7, i / 8);
    const hump = Math.sin((i / 8) * Math.PI) * 0.12 * H;
    ctx.lineTo(f * x, -0.2 * H - hump - (i % 2 ? 0.06 * H : 0));
  }
  ctx.lineTo(f * bodyL * 0.7, -0.05 * H);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  leg(f * bodyL * 0.6, 0, true, false);
  leg(-f * bodyL * 0.6, Math.PI, false, false);
  // голова
  const neck = [f * bodyL * 0.85, -0.12 * H + Math.sin(lean) * -bodyL * 0.85];
  ctx.save();
  ctx.translate(neck[0], neck[1]);
  ctx.rotate(P.hd * f);
  const hl = 0.42 * H;
  ctx.fillStyle = shade(fur, -0.05);
  ctx.beginPath();
  ctx.moveTo(-f * 0.08 * H, -0.16 * H);
  ctx.quadraticCurveTo(f * hl * 0.5, -0.22 * H, f * hl, -0.04 * H);
  ctx.lineTo(f * hl * 0.95, 0.02 * H);
  ctx.lineTo(f * 0.05 * H, 0.08 * H);
  ctx.closePath();
  ctx.fill();
  // челюсть
  ctx.save();
  ctx.translate(f * 0.05 * H, 0.04 * H);
  ctx.rotate(P.jaw * 0.5 * f);
  ctx.fillStyle = shade(fur, -0.3);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(f * hl * 0.85, 0);
  ctx.lineTo(f * hl * 0.7, 0.07 * H);
  ctx.lineTo(0, 0.08 * H);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e8e0d0';
  for (let i = 1; i < 5; i++) {
    const x = f * hl * (0.2 + i * 0.15);
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + f * 3, -0.04 * H * (P.jaw > 0.3 ? 1 : 0.3)); ctx.lineTo(x + f * 6, 0); ctx.fill();
  }
  ctx.restore();
  // уши / рога
  ctx.fillStyle = shade(fur, -0.3);
  ctx.beginPath();
  ctx.moveTo(f * 0.02 * H, -0.15 * H);
  ctx.lineTo(-f * 0.04 * H, -0.32 * H);
  ctx.lineTo(f * 0.12 * H, -0.18 * H);
  ctx.fill();
  if (look.horns) {
    ctx.strokeStyle = '#d8ccb0';
    ctx.lineWidth = 0.05 * H;
    ctx.beginPath();
    ctx.moveTo(f * 0.06 * H, -0.17 * H);
    ctx.quadraticCurveTo(-f * 0.1 * H, -0.45 * H, -f * 0.3 * H, -0.38 * H);
    ctx.stroke();
  }
  // глаз
  ctx.fillStyle = look.eye || '#ffd040';
  ctx.shadowColor = look.eye || '#ffd040';
  ctx.shadowBlur = 10;
  ctx.beginPath(); ctx.arc(f * hl * 0.45, -0.1 * H, 0.03 * H, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  const mouth = [f * hl * 0.9, 0.04 * H];
  ctx.restore();
  ctx.restore();
  // точка «оружия» — пасть или лапа
  return { tip: [neck[0] + mouth[0], bodyY + neck[1] + mouth[1]], hand: [neck[0], bodyY + neck[1]] };
}
