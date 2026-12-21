// Фоны арен: рисуются один раз в отдельные холсты, потом сдвигаются с параллаксом.
import { makeRng, shade, mix, hashString } from './util.js';

export const VIEW_H = 540;
export const GROUND_Y = 452;

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function buildScene(theme, worldW, viewW) {
  const rng = makeRng(hashString(theme.props + worldW));
  const sky = canvas(viewW, VIEW_H);
  drawSky(sky.getContext('2d'), theme, viewW, rng);
  const farW = Math.ceil((worldW - viewW) * 0.25 + viewW) + 40;
  const far = canvas(farW, VIEW_H);
  const midW = Math.ceil((worldW - viewW) * 0.55 + viewW) + 40;
  const mid = canvas(midW, VIEW_H);
  const ground = canvas(worldW, VIEW_H - GROUND_Y + 200);
  const lights = [];
  drawFar(far.getContext('2d'), theme, farW, rng);
  drawMid(mid.getContext('2d'), theme, midW, rng, lights);
  drawGround(ground.getContext('2d'), theme, worldW, rng);
  return { sky, far, mid, ground, lights, theme };
}

function drawSky(c, th, w, rng) {
  const g = c.createLinearGradient(0, 0, 0, GROUND_Y);
  g.addColorStop(0, th.sky[0]);
  g.addColorStop(1, th.sky[1]);
  c.fillStyle = g;
  c.fillRect(0, 0, w, VIEW_H);
  // светило / свечение
  const lx = w * (0.25 + rng() * 0.5), ly = 110 + rng() * 60;
  const rg = c.createRadialGradient(lx, ly, 0, lx, ly, 260);
  rg.addColorStop(0, th.light + 'aa');
  rg.addColorStop(0.15, th.light + '44');
  rg.addColorStop(1, th.light + '00');
  c.fillStyle = rg;
  c.fillRect(0, 0, w, VIEW_H);
  if (th.props === 'void') {
    c.strokeStyle = '#b090ff88';
    c.lineWidth = 3;
    c.beginPath(); c.arc(lx, ly, 46, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#05040a';
    c.beginPath(); c.arc(lx, ly, 42, 0, Math.PI * 2); c.fill();
  } else {
    c.fillStyle = mix(th.light, '#ffffff', 0.5) + 'cc';
    c.beginPath(); c.arc(lx, ly, 22, 0, Math.PI * 2); c.fill();
  }
  // звёзды или облака
  for (let i = 0; i < 70; i++) {
    c.fillStyle = `rgba(255,255,255,${0.1 + rng() * 0.3})`;
    c.fillRect(rng() * w, rng() * GROUND_Y * 0.6, 1.5, 1.5);
  }
  for (let i = 0; i < 7; i++) {
    const cx = rng() * w, cy = 40 + rng() * 200, cw = 120 + rng() * 220;
    c.fillStyle = shade(th.sky[1], 0.08) + '33';
    c.beginPath(); c.ellipse(cx, cy, cw, 14 + rng() * 10, 0, 0, Math.PI * 2); c.fill();
  }
}

function silhouetteHills(c, w, base, amp, color, rng, rough = 0.5) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, VIEW_H);
  let y = base;
  for (let x = 0; x <= w + 20; x += 20) {
    y += (rng() - 0.5) * amp * rough;
    y = Math.max(base - amp, Math.min(base + amp * 0.3, y));
    c.lineTo(x, y);
  }
  c.lineTo(w + 20, VIEW_H);
  c.closePath();
  c.fill();
}

function drawFar(c, th, w, rng) {
  const col = th.far;
  switch (th.props) {
    case 'forest':
      silhouetteHills(c, w, 330, 60, shade(col, 0.05), rng);
      for (let x = 0; x < w; x += 18 + rng() * 22) tree(c, x, 380, 120 + rng() * 120, col, rng);
      break;
    case 'snow':
      mountains(c, w, 220, 180, col, rng, '#f0f4ff');
      break;
    case 'castle':
      silhouetteHills(c, w, 360, 40, col, rng);
      for (let x = 40; x < w; x += 220 + rng() * 160) tower(c, x, 360, 40 + rng() * 30, 140 + rng() * 120, col, rng);
      break;
    case 'cave':
      c.fillStyle = col;
      for (let x = 0; x < w; x += 30 + rng() * 40) {
        const h = 60 + rng() * 160;
        c.beginPath(); c.moveTo(x - 20, 0); c.lineTo(x + 20 + rng() * 20, 0); c.lineTo(x + 5, h); c.closePath(); c.fill();
      }
      silhouetteHills(c, w, 360, 80, col, rng, 1);
      break;
    case 'temple':
    case 'throne':
      silhouetteHills(c, w, 380, 30, col, rng);
      for (let x = 30; x < w; x += 120) {
        c.fillStyle = col;
        c.fillRect(x, 160 + rng() * 40, 34, 300);
        c.fillRect(x - 6, 150 + rng() * 30, 46, 14);
      }
      if (th.props === 'throne') {
        const tx = w / 2;
        c.fillStyle = shade(col, -0.2);
        c.fillRect(tx - 90, 120, 180, 300);
        c.beginPath(); c.moveTo(tx - 110, 130); c.lineTo(tx, 40); c.lineTo(tx + 110, 130); c.fill();
      }
      break;
    case 'swamp':
      silhouetteHills(c, w, 390, 20, col, rng);
      for (let x = 0; x < w; x += 60 + rng() * 80) deadTree(c, x, 400, 100 + rng() * 120, col, rng);
      break;
    case 'void':
      for (let i = 0; i < 14; i++) {
        const x = rng() * w, y = 80 + rng() * 260, s = 20 + rng() * 50;
        c.fillStyle = col;
        c.beginPath(); c.moveTo(x - s, y); c.lineTo(x + s, y - s * 0.2); c.lineTo(x + s * 0.3, y + s * 1.2); c.closePath(); c.fill();
      }
      break;
    default: // руины
      mountains(c, w, 260, 150, col, rng, null);
  }
}

function drawMid(c, th, w, rng, lights) {
  const col = th.mid;
  switch (th.props) {
    case 'forest':
      for (let x = 0; x < w; x += 70 + rng() * 90) tree(c, x, GROUND_Y + 10, 260 + rng() * 160, col, rng, true);
      break;
    case 'snow':
      for (let x = 0; x < w; x += 50 + rng() * 80) pine(c, x, GROUND_Y + 8, 120 + rng() * 120, col);
      break;
    case 'castle':
      c.fillStyle = col;
      c.fillRect(0, 250, w, 220);
      for (let x = 0; x < w; x += 40) c.fillRect(x, 230, 24, 24);
      for (let x = 60; x < w; x += 260 + rng() * 120) {
        c.fillStyle = shade(col, -0.25);
        c.beginPath(); c.moveTo(x, 330); c.lineTo(x, 290); c.arc(x + 30, 290, 30, Math.PI, 0); c.lineTo(x + 60, 330); c.closePath(); c.fill();
        banner(c, x + 130, 270, '#6a1a1a');
        lights.push({ x: x + 30, y: 300, c: '#ffb060', r: 40, layer: 'mid' });
      }
      break;
    case 'cave':
      for (let x = 0; x < w; x += 90 + rng() * 120) crystal(c, x, GROUND_Y + 5, 40 + rng() * 60, th.light, lights);
      break;
    case 'temple':
    case 'throne':
      for (let x = 50; x < w; x += 300) {
        c.fillStyle = col;
        c.fillRect(x, 200, 40, 270);
        c.fillRect(x - 10, 190, 60, 16);
        brazier(c, x + 150, GROUND_Y - 4, lights);
      }
      break;
    case 'swamp':
      for (let x = 0; x < w; x += 90 + rng() * 120) deadTree(c, x, GROUND_Y + 10, 180 + rng() * 120, col, rng);
      for (let x = 0; x < w; x += 8 + rng() * 14) {
        c.strokeStyle = shade(col, 0.15);
        c.lineWidth = 2;
        c.beginPath(); c.moveTo(x, GROUND_Y + 5); c.lineTo(x + (rng() - 0.5) * 10, GROUND_Y - 30 - rng() * 40); c.stroke();
      }
      break;
    case 'void':
      for (let x = 50; x < w; x += 160 + rng() * 160) {
        const h = 100 + rng() * 200;
        const y0 = GROUND_Y - h - rng() * 80;
        c.fillStyle = col;
        c.fillRect(x, y0, 34, h);
        c.strokeStyle = th.light + '66'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(x + 8, y0 + 20); c.lineTo(x + 20, y0 + h * 0.5); c.lineTo(x + 12, y0 + h - 10); c.stroke();
      }
      break;
    default: // руины
      for (let x = 30; x < w; x += 140 + rng() * 140) {
        const h = 80 + rng() * 200;
        column(c, x, GROUND_Y + 6, h, col, rng);
      }
      for (let x = 200; x < w; x += 500 + rng() * 300) arch(c, x, GROUND_Y + 6, col);
  }
}

function drawGround(c, th, w, rng) {
  const h = c.canvas.height;
  const g = c.createLinearGradient(0, 0, 0, 80);
  g.addColorStop(0, th.groundTop);
  g.addColorStop(0.12, th.ground);
  g.addColorStop(1, shade(th.ground, -0.4));
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  c.fillStyle = shade(th.groundTop, 0.15);
  c.fillRect(0, 0, w, 3);
  if (th.props === 'castle' || th.props === 'temple' || th.props === 'throne' || th.props === 'ruins') {
    c.strokeStyle = shade(th.ground, -0.3);
    c.lineWidth = 1.5;
    for (let row = 0; row < 4; row++) {
      const y = 6 + row * (14 + row * 6);
      c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke();
      for (let x = (row % 2) * 30; x < w; x += 60 + row * 20) {
        c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 14 + row * 6); c.stroke();
      }
    }
  } else {
    for (let i = 0; i < w / 6; i++) {
      c.fillStyle = shade(th.ground, (rng() - 0.5) * 0.4);
      c.fillRect(rng() * w, 4 + rng() * 60, 2 + rng() * 4, 2);
    }
    if (th.props === 'forest' || th.props === 'swamp') {
      c.strokeStyle = shade(th.groundTop, 0.2);
      for (let x = 0; x < w; x += 3 + rng() * 6) {
        c.lineWidth = 1;
        c.beginPath(); c.moveTo(x, 2); c.lineTo(x + (rng() - 0.5) * 6, -4 - rng() * 8); c.stroke();
      }
    }
  }
  // края арены — тёмные стены
  for (const side of [0, 1]) {
    const gx = c.createLinearGradient(side ? w - 70 : 0, 0, side ? w : 70, 0);
    gx.addColorStop(side ? 0 : 1, 'rgba(0,0,0,0)');
    gx.addColorStop(side ? 1 : 0, 'rgba(0,0,0,0.6)');
    c.fillStyle = gx;
    c.fillRect(side ? w - 70 : 0, 0, 70, h);
  }
}

// ---------- предметы фона
function mountains(c, w, base, amp, col, rng, cap) {
  let x = -50;
  while (x < w + 50) {
    const pw = 120 + rng() * 200, ph = amp * (0.5 + rng() * 0.6);
    c.fillStyle = col;
    c.beginPath(); c.moveTo(x, VIEW_H); c.lineTo(x + pw / 2, base + amp - ph); c.lineTo(x + pw, VIEW_H); c.fill();
    if (cap) {
      c.fillStyle = cap;
      c.beginPath();
      const tx = x + pw / 2, ty = base + amp - ph;
      c.moveTo(tx, ty); c.lineTo(tx - pw * 0.12, ty + ph * 0.18); c.lineTo(tx, ty + ph * 0.12); c.lineTo(tx + pw * 0.12, ty + ph * 0.2); c.fill();
    }
    x += pw * 0.55;
  }
}

function tree(c, x, base, h, col, rng, trunk) {
  c.fillStyle = col;
  const tw = trunk ? 14 + rng() * 10 : 4;
  c.fillRect(x - tw / 2, base - h, tw, h);
  c.beginPath();
  c.ellipse(x, base - h, h * 0.25, h * 0.35, 0, 0, Math.PI * 2);
  c.fill();
  if (trunk) {
    c.strokeStyle = col; c.lineWidth = 5;
    for (let i = 0; i < 3; i++) {
      const y = base - h * (0.4 + i * 0.15);
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rng() - 0.5) * 120, y - 30 - rng() * 40); c.stroke();
    }
  }
}

function pine(c, x, base, h, col) {
  c.fillStyle = col;
  c.fillRect(x - 4, base - h * 0.3, 8, h * 0.3);
  for (let i = 0; i < 4; i++) {
    const y = base - h * 0.25 - i * h * 0.2;
    const wd = h * (0.32 - i * 0.06);
    c.beginPath(); c.moveTo(x - wd, y); c.lineTo(x, y - h * 0.32); c.lineTo(x + wd, y); c.fill();
    c.fillStyle = '#e8eef8';
    c.beginPath(); c.moveTo(x - wd * 0.4, y - h * 0.2); c.lineTo(x, y - h * 0.32); c.lineTo(x + wd * 0.4, y - h * 0.2); c.fill();
    c.fillStyle = col;
  }
}

function deadTree(c, x, base, h, col, rng) {
  c.strokeStyle = col;
  c.lineCap = 'round';
  const branch = (x0, y0, a, len, w, d) => {
    const x1 = x0 + Math.sin(a) * len, y1 = y0 - Math.cos(a) * len;
    c.lineWidth = w;
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    if (d > 0) {
      branch(x1, y1, a - 0.5 - rng() * 0.3, len * 0.65, w * 0.6, d - 1);
      branch(x1, y1, a + 0.4 + rng() * 0.3, len * 0.6, w * 0.6, d - 1);
    }
  };
  branch(x, base, (rng() - 0.5) * 0.3, h * 0.45, 9, 3);
}

function tower(c, x, base, w, h, col) {
  c.fillStyle = col;
  c.fillRect(x, base - h, w, h);
  for (let i = 0; i < 3; i++) c.fillRect(x + i * (w / 3), base - h - 10, w / 5, 10);
  c.beginPath(); c.moveTo(x - 6, base - h - 10); c.lineTo(x + w / 2, base - h - 60); c.lineTo(x + w + 6, base - h - 10); c.fill();
  c.fillStyle = '#ffb06055';
  c.fillRect(x + w / 2 - 3, base - h + 30, 6, 10);
}

function column(c, x, base, h, col, rng) {
  c.fillStyle = col;
  c.fillRect(x, base - h, 30, h);
  c.fillRect(x - 5, base - 14, 40, 14);
  // обломанный верх
  c.beginPath();
  c.moveTo(x, base - h); c.lineTo(x + 8, base - h - 10 - rng() * 14); c.lineTo(x + 18, base - h - 4); c.lineTo(x + 30, base - h - 16 * rng()); c.lineTo(x + 30, base - h);
  c.fill();
  c.strokeStyle = shade(col, -0.25); c.lineWidth = 2;
  for (let i = 1; i < 3; i++) { c.beginPath(); c.moveTo(x + i * 10, base - h + 4); c.lineTo(x + i * 10, base - 14); c.stroke(); }
}

function arch(c, x, base, col) {
  c.fillStyle = col;
  c.fillRect(x, base - 220, 30, 220);
  c.fillRect(x + 150, base - 220, 30, 220);
  c.beginPath();
  c.moveTo(x, base - 220);
  c.arc(x + 90, base - 220, 90, Math.PI, 0);
  c.lineTo(x + 180, base - 250);
  c.lineTo(x, base - 250);
  c.closePath();
  c.fill();
  c.fillStyle = shade(col, -0.3);
  c.beginPath(); c.arc(x + 90, base - 220, 60, Math.PI, 0); c.fill();
}

function banner(c, x, y, color) {
  c.fillStyle = color;
  c.beginPath(); c.moveTo(x, y); c.lineTo(x + 34, y); c.lineTo(x + 34, y + 90); c.lineTo(x + 17, y + 76); c.lineTo(x, y + 90); c.closePath(); c.fill();
  c.fillStyle = '#c0a06088';
  c.beginPath(); c.arc(x + 17, y + 32, 9, 0, Math.PI * 2); c.fill();
}

function crystal(c, x, base, h, light, lights) {
  for (let i = -1; i <= 1; i++) {
    const hh = h * (i === 0 ? 1 : 0.6);
    c.fillStyle = light + (i === 0 ? '99' : '66');
    c.beginPath(); c.moveTo(x + i * 14 - 8, base); c.lineTo(x + i * 18, base - hh); c.lineTo(x + i * 14 + 8, base); c.closePath(); c.fill();
  }
  lights.push({ x, y: base - h * 0.5, c: light, r: 70, layer: 'mid' });
}

function brazier(c, x, base, lights) {
  c.fillStyle = '#2a1a14';
  c.fillRect(x - 4, base - 60, 8, 60);
  c.beginPath(); c.moveTo(x - 22, base - 70); c.lineTo(x + 22, base - 70); c.lineTo(x + 12, base - 56); c.lineTo(x - 12, base - 56); c.closePath(); c.fill();
  lights.push({ x, y: base - 76, c: '#ff8030', r: 70, layer: 'mid', fire: true });
}
