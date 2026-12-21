// Арены сверху: пол, край круга и всё, что за ним. Рисуется один раз в отдельный холст.
import { makeRng, shade, mix, hashString } from './util.js';

export const VIEW_H = 720;
const TAU = Math.PI * 2;

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// world: { size, cx, cy, R }
export function buildScene(theme, world) {
  const rng = makeRng(hashString(theme.props + world.R));
  const size = world.size;
  const floor = canvas(size, size);
  const c = floor.getContext('2d');
  const { cx, cy, R } = world;
  const lights = [];
  const tops = []; // то, что выше бойцов (кроны, верх колонн) — отдельный слой
  const top = canvas(size, size);
  const t = top.getContext('2d');

  // за пределами арены
  c.fillStyle = shade(theme.ground, -0.45);
  c.fillRect(0, 0, size, size);
  speckle(c, rng, 0, 0, size, size, shade(theme.ground, -0.3), 900, 2, 7);

  // пол арены
  c.save();
  c.beginPath(); c.arc(cx, cy, R + 6, 0, TAU); c.clip();
  const g = c.createRadialGradient(cx, cy, 0, cx, cy, R);
  g.addColorStop(0, shade(theme.groundTop, -0.05));
  g.addColorStop(1, theme.ground);
  c.fillStyle = g;
  c.fillRect(cx - R - 10, cy - R - 10, R * 2 + 20, R * 2 + 20);
  floorPattern(c, theme, rng, cx, cy, R);
  c.restore();

  // край арены и то, что за ним
  edge(c, t, theme, rng, cx, cy, R, lights);
  void tops;
  return { floor, top, lights, theme };
}

function speckle(c, rng, x0, y0, w, h, color, n, rmin, rmax) {
  c.fillStyle = color;
  for (let i = 0; i < n; i++) {
    c.globalAlpha = 0.15 + rng() * 0.35;
    c.beginPath();
    c.arc(x0 + rng() * w, y0 + rng() * h, rmin + rng() * (rmax - rmin), 0, TAU);
    c.fill();
  }
  c.globalAlpha = 1;
}

function blotch(c, x, y, r, color, alpha) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color + Math.round(alpha * 255).toString(16).padStart(2, '0'));
  g.addColorStop(1, color + '00');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

function floorPattern(c, th, rng, cx, cy, R) {
  const x0 = cx - R, y0 = cy - R, D = R * 2;
  const p = th.props;
  // пятна света и тени
  for (let i = 0; i < 26; i++) blotch(c, x0 + rng() * D, y0 + rng() * D, 60 + rng() * 160, rng() < 0.5 ? '#000000' : shade(th.groundTop, 0.2), 0.12 + rng() * 0.1);
  if (p === 'castle' || p === 'temple' || p === 'throne' || p === 'ruins') {
    // плиты
    const tile = p === 'ruins' ? 64 : 72;
    c.strokeStyle = shade(th.ground, -0.35);
    c.lineWidth = 2;
    for (let y = y0; y < y0 + D; y += tile) {
      const off = (Math.floor((y - y0) / tile) % 2) * tile / 2;
      for (let x = x0 - off; x < x0 + D; x += tile) {
        if (p === 'ruins' && rng() < 0.18) continue; // выбитые плиты
        c.fillStyle = shade(th.groundTop, (rng() - 0.6) * 0.18);
        c.globalAlpha = 0.55;
        c.fillRect(x + 2, y + 2, tile - 4, tile - 4);
        c.globalAlpha = 1;
        c.strokeRect(x + 1, y + 1, tile - 2, tile - 2);
        if (rng() < 0.12) { // трещина
          c.beginPath();
          let px = x + rng() * tile, py = y + rng() * tile;
          c.moveTo(px, py);
          for (let k = 0; k < 3; k++) { px += (rng() - 0.5) * 30; py += (rng() - 0.5) * 30; c.lineTo(px, py); }
          c.stroke();
        }
      }
    }
    if (p === 'temple' || p === 'throne') {
      // знак в центре
      c.strokeStyle = shade(th.light, -0.2) + '66';
      c.lineWidth = 6;
      c.beginPath(); c.arc(cx, cy, R * 0.42, 0, TAU); c.stroke();
      c.lineWidth = 3;
      c.beginPath(); c.arc(cx, cy, R * 0.36, 0, TAU); c.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        c.beginPath(); c.moveTo(cx + Math.cos(a) * R * 0.36, cy + Math.sin(a) * R * 0.36); c.lineTo(cx + Math.cos(a) * R * 0.12, cy + Math.sin(a) * R * 0.12); c.stroke();
      }
    }
    if (p === 'throne') {
      // ковёр к трону
      c.fillStyle = '#5a1810aa';
      c.fillRect(cx - 50, cy - R, 100, R * 0.7);
      c.strokeStyle = '#c09040aa'; c.lineWidth = 3;
      c.strokeRect(cx - 46, cy - R, 92, R * 0.7);
    }
  } else if (p === 'forest') {
    for (let i = 0; i < 700; i++) {
      const x = x0 + rng() * D, y = y0 + rng() * D;
      c.strokeStyle = shade('#4a5a2a', (rng() - 0.5) * 0.4);
      c.lineWidth = 1.5;
      c.beginPath();
      for (let k = 0; k < 3; k++) { c.moveTo(x, y); c.lineTo(x + (rng() - 0.5) * 8, y - 4 - rng() * 6); }
      c.stroke();
    }
    for (let i = 0; i < 140; i++) { // листья
      c.fillStyle = rng() < 0.5 ? '#6a5a24' : '#7a3a1a';
      c.globalAlpha = 0.6;
      c.beginPath(); c.ellipse(x0 + rng() * D, y0 + rng() * D, 4, 2, rng() * 3, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    // корни
    c.strokeStyle = '#2a2014'; c.lineWidth = 5; c.lineCap = 'round';
    for (let i = 0; i < 10; i++) {
      const a = rng() * TAU;
      let x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
      c.beginPath(); c.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x -= Math.cos(a) * 30 + (rng() - 0.5) * 24; y -= Math.sin(a) * 30 + (rng() - 0.5) * 24; c.lineTo(x, y); }
      c.stroke();
    }
  } else if (p === 'swamp') {
    for (let i = 0; i < 14; i++) {
      const x = x0 + rng() * D, y = y0 + rng() * D, r = 30 + rng() * 80;
      if (Math.hypot(x - cx, y - cy) > R - 20) continue;
      c.fillStyle = '#1a2a24';
      c.globalAlpha = 0.75;
      c.beginPath(); c.ellipse(x, y, r, r * 0.7, rng() * 3, 0, TAU); c.fill();
      c.strokeStyle = '#4a6a3a'; c.globalAlpha = 0.4; c.lineWidth = 2; c.stroke();
      c.fillStyle = '#5a7a3a';
      for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(x + (rng() - 0.5) * r, y + (rng() - 0.5) * r * 0.6, 4 + rng() * 5, 0, TAU); c.fill(); }
    }
    c.globalAlpha = 1;
    speckle(c, rng, x0, y0, D, D, '#4a5a2a', 500, 1, 4);
  } else if (p === 'cave') {
    speckle(c, rng, x0, y0, D, D, shade(th.ground, -0.3), 600, 2, 9);
    speckle(c, rng, x0, y0, D, D, shade(th.groundTop, 0.15), 300, 1, 4);
    // кристаллы и рельсы
    c.strokeStyle = '#4a3a2a'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(x0, cy + R * 0.55); c.lineTo(x0 + D, cy + R * 0.42); c.stroke();
    c.beginPath(); c.moveTo(x0, cy + R * 0.62); c.lineTo(x0 + D, cy + R * 0.49); c.stroke();
    c.lineWidth = 6; c.strokeStyle = '#2a2018';
    for (let x = x0; x < x0 + D; x += 34) { c.beginPath(); c.moveTo(x, cy + R * 0.53 - (x - x0) / D * R * 0.13); c.lineTo(x, cy + R * 0.64 - (x - x0) / D * R * 0.13); c.stroke(); }
  } else if (p === 'snow') {
    for (let i = 0; i < 30; i++) blotch(c, x0 + rng() * D, y0 + rng() * D, 50 + rng() * 120, '#ffffff', 0.25);
    c.strokeStyle = '#a8b4c4'; c.lineWidth = 1.5;
    for (let i = 0; i < 60; i++) { // следы ветра
      const x = x0 + rng() * D, y = y0 + rng() * D;
      c.globalAlpha = 0.4;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 30, y - 6, x + 60 + rng() * 40, y + 2); c.stroke();
    }
    c.globalAlpha = 1;
  } else if (p === 'void') {
    // плиты над бездной, со светящимися трещинами
    c.strokeStyle = '#b090ff';
    c.shadowColor = '#b090ff'; c.shadowBlur = 8;
    c.lineWidth = 1.5;
    for (let i = 0; i < 26; i++) {
      let x = x0 + rng() * D, y = y0 + rng() * D;
      c.globalAlpha = 0.25 + rng() * 0.4;
      c.beginPath(); c.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (rng() - 0.5) * 60; y += (rng() - 0.5) * 60; c.lineTo(x, y); }
      c.stroke();
    }
    c.shadowBlur = 0; c.globalAlpha = 1;
    speckle(c, rng, x0, y0, D, D, '#3a2e5a', 300, 1, 5);
  }
  // общий шум
  speckle(c, rng, x0, y0, D, D, shade(th.ground, -0.4), 900, 0.6, 2.2);
}

// Край арены: стена, деревья, скалы, бездна — и источники света
function edge(c, t, th, rng, cx, cy, R, lights) {
  const p = th.props;
  const ringPts = (n, rr) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU + rng() * 0.05;
    return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, a];
  });
  // тень по краю пола
  const sg = c.createRadialGradient(cx, cy, R * 0.75, cx, cy, R + 4);
  sg.addColorStop(0, 'rgba(0,0,0,0)');
  sg.addColorStop(1, 'rgba(0,0,0,0.45)');
  c.fillStyle = sg;
  c.beginPath(); c.arc(cx, cy, R + 4, 0, TAU); c.fill();

  const stoneRing = (color, w) => {
    c.strokeStyle = shade(color, -0.4); c.lineWidth = w + 6;
    c.beginPath(); c.arc(cx, cy, R + w / 2, 0, TAU); c.stroke();
    c.strokeStyle = color; c.lineWidth = w;
    c.beginPath(); c.arc(cx, cy, R + w / 2, 0, TAU); c.stroke();
    // швы
    c.strokeStyle = shade(color, -0.35); c.lineWidth = 2;
    const n = Math.round((TAU * R) / 46);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      c.lineTo(cx + Math.cos(a) * (R + w), cy + Math.sin(a) * (R + w));
      c.stroke();
    }
    c.strokeStyle = shade(color, 0.25); c.lineWidth = 2;
    c.beginPath(); c.arc(cx, cy, R + 1, 0, TAU); c.stroke();
  };
  const brazier = (x, y, col) => {
    c.fillStyle = '#2a2420';
    c.beginPath(); c.arc(x, y, 15, 0, TAU); c.fill();
    c.strokeStyle = '#6a5a48'; c.lineWidth = 3; c.stroke();
    lights.push({ x, y, r: 170, c: col, fire: true });
  };
  const pillar = (x, y, r, color, broken) => {
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.beginPath(); c.ellipse(x + r * 0.5, y + r * 0.6, r * 1.1, r * 0.9, 0.5, 0, TAU); c.fill();
    const g = c.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    g.addColorStop(0, shade(color, 0.3));
    g.addColorStop(1, shade(color, -0.3));
    c.fillStyle = g;
    c.beginPath();
    if (broken) {
      for (let i = 0; i <= 10; i++) {
        const a = (i / 10) * TAU, rr = r * (0.85 + rng() * 0.2);
        if (i === 0) c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
    } else c.arc(x, y, r, 0, TAU);
    c.fill();
    c.strokeStyle = shade(color, -0.5); c.lineWidth = 2; c.stroke();
    c.strokeStyle = shade(color, 0.1); c.lineWidth = 1;
    c.beginPath(); c.arc(x, y, r * 0.65, 0, TAU); c.stroke();
  };
  const rock = (ctx, x, y, r, color) => {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(x + r * 0.3, y + r * 0.4, r, r * 0.8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * TAU, rr = r * (0.75 + rng() * 0.35);
      if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = shade(color, -0.4); ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = shade(color, 0.2);
    ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.3, 0, TAU); ctx.fill();
  };
  const tree = (x, y, r, color) => {
    t.fillStyle = 'rgba(0,0,0,0.3)';
    t.beginPath(); t.arc(x + r * 0.35, y + r * 0.45, r, 0, TAU); t.fill();
    for (let k = 0; k < 6; k++) {
      const a = rng() * TAU, d = rng() * r * 0.45;
      t.fillStyle = shade(color, (rng() - 0.5) * 0.3 - k * 0.02);
      t.beginPath(); t.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.55 + rng() * 0.3), 0, TAU); t.fill();
    }
    t.fillStyle = shade(color, 0.2);
    t.globalAlpha = 0.5;
    t.beginPath(); t.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, TAU); t.fill();
    t.globalAlpha = 1;
  };
  switch (p) {
    case 'ruins': {
      stoneRing(shade(th.groundTop, -0.1), 18);
      for (const [x, y] of ringPts(14, R + 60)) pillar(x, y, 26, '#6a6058', rng() < 0.6);
      for (let i = 0; i < 40; i++) { const a = rng() * TAU, d = R + 30 + rng() * 140; rock(c, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 6 + rng() * 14, '#5a524a'); }
      for (const [x, y] of ringPts(5, R - 26)) { const a = Math.atan2(y - cy, x - cx); void a; brazier(x, y, th.light); }
      break;
    }
    case 'forest': {
      for (let i = 0; i < 70; i++) {
        const a = rng() * TAU, d = R + 40 + rng() * 170;
        tree(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 50 + rng() * 40, rng() < 0.5 ? '#2a3a22' : '#34421f');
      }
      for (let i = 0; i < 30; i++) { const a = rng() * TAU; rock(c, cx + Math.cos(a) * (R + 10), cy + Math.sin(a) * (R + 10), 8 + rng() * 12, '#4a4a3a'); }
      lights.push({ x: cx - R * 0.3, y: cy - R * 0.4, r: 260, c: th.light, fire: false });
      lights.push({ x: cx + R * 0.4, y: cy + R * 0.2, r: 220, c: th.light, fire: false });
      break;
    }
    case 'castle': {
      stoneRing('#5a5a66', 40);
      // зубцы
      c.fillStyle = '#6a6a78';
      const n = 48;
      for (let i = 0; i < n; i += 2) {
        const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU;
        c.beginPath();
        c.arc(cx, cy, R + 40, a0, a1);
        c.arc(cx, cy, R + 58, a1, a0, true);
        c.closePath(); c.fill();
        c.strokeStyle = '#34343c'; c.lineWidth = 2; c.stroke();
      }
      for (const [x, y] of ringPts(6, R + 20)) pillar(x, y, 34, '#6a6a78', false);
      for (const [x, y] of ringPts(6, R - 24)) brazier(x, y, '#ffb070');
      break;
    }
    case 'swamp': {
      c.fillStyle = '#121c18';
      c.beginPath(); c.arc(cx, cy, R + 400, 0, TAU); c.arc(cx, cy, R + 14, 0, TAU, true); c.fill();
      for (let i = 0; i < 90; i++) {
        const a = rng() * TAU, d = R + 6 + rng() * 60;
        const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
        c.strokeStyle = shade('#5a6a30', (rng() - 0.5) * 0.4); c.lineWidth = 2;
        for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rng() - 0.5) * 20, y + (rng() - 0.5) * 20); c.stroke(); }
      }
      for (let i = 0; i < 26; i++) {
        const a = rng() * TAU, d = R + 90 + rng() * 140;
        tree(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 40 + rng() * 30, '#26301e');
      }
      for (let i = 0; i < 6; i++) { const a = rng() * TAU; lights.push({ x: cx + Math.cos(a) * (R + 40), y: cy + Math.sin(a) * (R + 40), r: 120, c: '#c0e070', fire: false, wisp: true }); }
      break;
    }
    case 'cave': {
      c.fillStyle = '#0c0a0e';
      c.beginPath(); c.arc(cx, cy, R + 500, 0, TAU); c.arc(cx, cy, R + 30, 0, TAU, true); c.fill();
      for (let i = 0; i < 70; i++) { const a = rng() * TAU, d = R + 10 + rng() * 60; rock(c, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 18 + rng() * 30, shade('#3e3540', (rng() - 0.5) * 0.3)); }
      for (let i = 0; i < 7; i++) {
        const a = rng() * TAU, d = R + 20;
        const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
        c.fillStyle = '#a080ff';
        c.shadowColor = '#a080ff'; c.shadowBlur = 16;
        for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rng() - 0.5) * 30, y + (rng() - 0.5) * 30); c.lineTo(x + (rng() - 0.5) * 10, y + (rng() - 0.5) * 10); c.fill(); }
        c.shadowBlur = 0;
        lights.push({ x, y, r: 160, c: '#a080ff', fire: false });
      }
      for (const [x, y] of ringPts(3, R - 30)) brazier(x, y, '#ffb070');
      break;
    }
    case 'snow': {
      c.fillStyle = '#dfe6ee';
      for (let i = 0; i < 60; i++) { const a = rng() * TAU, d = R + 20 + rng() * 200; c.globalAlpha = 0.7; c.beginPath(); c.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 40 + rng() * 60, 25 + rng() * 30, a, 0, TAU); c.fill(); }
      c.globalAlpha = 1;
      for (let i = 0; i < 40; i++) { const a = rng() * TAU, d = R + 20 + rng() * 120; rock(c, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 14 + rng() * 26, '#6a7484'); }
      for (let i = 0; i < 20; i++) {
        const a = rng() * TAU, d = R + 120 + rng() * 120;
        tree(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 36 + rng() * 20, '#2a3a3a');
      }
      for (const [x, y] of ringPts(4, R - 26)) brazier(x, y, '#ffb070');
      break;
    }
    case 'temple':
    case 'throne': {
      stoneRing(shade(th.groundTop, -0.1), 30);
      for (const [x, y] of ringPts(12, R + 46)) pillar(x, y, 30, p === 'throne' ? '#4a2a22' : '#6a3a2a', false);
      for (const [x, y] of ringPts(8, R - 26)) brazier(x, y, th.light);
      if (p === 'throne') {
        const x = cx, y = cy - R - 40;
        c.fillStyle = '#2a1410';
        c.fillRect(x - 70, y - 50, 140, 90);
        c.fillStyle = '#6a3018';
        c.fillRect(x - 46, y - 30, 92, 60);
        c.strokeStyle = '#c09040'; c.lineWidth = 4;
        c.strokeRect(x - 46, y - 30, 92, 60);
        lights.push({ x, y, r: 240, c: '#ff7030', fire: false });
      }
      break;
    }
    case 'void': {
      // за краем — бездна со звёздами
      c.save();
      c.beginPath(); c.arc(cx, cy, R + 1400, 0, TAU); c.arc(cx, cy, R + 16, 0, TAU, true); c.clip();
      c.fillStyle = '#05040a';
      c.fillRect(0, 0, c.canvas.width, c.canvas.height);
      for (let i = 0; i < 500; i++) {
        c.fillStyle = `rgba(${200 + rng() * 55},${180 + rng() * 60},255,${0.2 + rng() * 0.6})`;
        c.fillRect(rng() * c.canvas.width, rng() * c.canvas.height, 1.5, 1.5);
      }
      for (let i = 0; i < 30; i++) { // обломки
        const a = rng() * TAU, d = R + 60 + rng() * 260;
        rock(c, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 10 + rng() * 30, '#2a2440');
      }
      c.restore();
      c.strokeStyle = '#b090ff'; c.shadowColor = '#b090ff'; c.shadowBlur = 20; c.lineWidth = 3;
      c.beginPath(); c.arc(cx, cy, R + 12, 0, TAU); c.stroke();
      c.shadowBlur = 0;
      for (let i = 0; i < 5; i++) { const a = rng() * TAU; lights.push({ x: cx + Math.cos(a) * R * 0.6, y: cy + Math.sin(a) * R * 0.6, r: 200, c: '#b090ff', fire: false }); }
      break;
    }
    default:
      stoneRing(th.groundTop, 18);
  }
  // мягкий свет вокруг светильников, запечённый в пол
  for (const l of lights) blotch(c, l.x, l.y, l.r, mix(l.c, '#000000', 0.1), l.fire ? 0.22 : 0.12);
}
