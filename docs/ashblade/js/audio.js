// Звуки синтезируются WebAudio — без файлов.

export class Sound {
  constructor() {
    this.ctx = null;
    this.sfxVol = 0.7;
    this.musicVol = 0.4;
    this.drone = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
    this.sfx = this.ctx.createGain();
    this.sfx.connect(this.master);
    this.mus = this.ctx.createGain();
    this.mus.connect(this.master);
    this.setVolumes(this.sfxVol, this.musicVol);
    const len = this.ctx.sampleRate * 1;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }

  setVolumes(sfx, music) {
    this.sfxVol = sfx;
    this.musicVol = music;
    if (this.sfx) {
      this.sfx.gain.value = sfx * 0.9;
      this.mus.gain.value = music * 0.35;
    }
  }

  env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }

  noise(t, dur, { type = 'bandpass', f0 = 1000, f1 = f0, q = 1, peak = 0.5, a = 0.005 } = {}) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const fl = c.createBiquadFilter();
    fl.type = type;
    fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t);
    fl.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    this.env(g, t, a, peak, dur);
    src.connect(fl); fl.connect(g); g.connect(this.sfx);
    src.start(t, Math.random() * 0.5);
    src.stop(t + a + dur + 0.05);
  }

  tone(t, dur, { type = 'sine', f0 = 440, f1 = f0, peak = 0.3, a = 0.005 } = {}) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    this.env(g, t, a, peak, dur);
    o.connect(g); g.connect(this.sfx);
    o.start(t);
    o.stop(t + a + dur + 0.05);
  }

  play(name, opt = {}) {
    if (!this.ctx || this.sfxVol <= 0) return;
    const t = this.ctx.currentTime + 0.005;
    switch (name) {
      case 'swing':
        this.noise(t, 0.16, { f0: 600, f1: 2600, q: 2, peak: 0.25 });
        break;
      case 'heavySwing':
        this.noise(t, 0.3, { f0: 300, f1: 1400, q: 1.5, peak: 0.35 });
        break;
      case 'eswing':
        this.noise(t, opt.heavy ? 0.32 : 0.2, { f0: opt.heavy ? 250 : 450, f1: opt.heavy ? 1100 : 1800, q: 1.6, peak: 0.22 });
        break;
      case 'hit':
        this.noise(t, 0.12, { type: 'lowpass', f0: 2200, f1: 300, peak: 0.6 });
        this.tone(t, 0.14, { f0: 140, f1: 60, peak: 0.45 });
        break;
      case 'crit':
        this.noise(t, 0.35, { type: 'lowpass', f0: 3000, f1: 200, peak: 0.7 });
        this.tone(t, 0.4, { f0: 110, f1: 40, peak: 0.6 });
        this.tone(t, 0.6, { type: 'triangle', f0: 880, f1: 860, peak: 0.12 });
        break;
      case 'hurt':
        this.noise(t, 0.18, { type: 'lowpass', f0: 1200, f1: 200, peak: 0.6 });
        this.tone(t, 0.25, { type: 'triangle', f0: 120, f1: 50, peak: 0.5 });
        break;
      case 'block':
        this.tone(t, 0.12, { type: 'square', f0: 520, f1: 300, peak: 0.12 });
        this.noise(t, 0.1, { f0: 3000, f1: 1500, q: 3, peak: 0.35 });
        this.tone(t, 0.18, { f0: 160, f1: 90, peak: 0.3 });
        break;
      case 'parry': {
        for (const [f, p] of [[1320, 0.2], [1980, 0.14], [2790, 0.1], [3960, 0.06]]) this.tone(t, 0.7, { f0: f, f1: f * 0.995, peak: p, a: 0.002 });
        this.noise(t, 0.06, { f0: 5000, q: 2, peak: 0.5 });
        break;
      }
      case 'perfect':
        this.noise(t, 0.45, { f0: 3000, f1: 400, q: 1, peak: 0.3, a: 0.02 });
        for (const f of [660, 990, 1320]) this.tone(t + 0.02, 0.6, { f0: f, f1: f * 1.02, peak: 0.08, a: 0.03 });
        break;
      case 'roll':
        this.noise(t, 0.28, { type: 'lowpass', f0: 600, f1: 200, peak: 0.25, a: 0.03 });
        break;
      case 'jump':
        this.noise(t, 0.12, { type: 'lowpass', f0: 800, f1: 300, peak: 0.15 });
        break;
      case 'drink':
        for (let i = 0; i < 3; i++) this.tone(t + i * 0.12, 0.08, { f0: 300 + i * 40, f1: 200, peak: 0.15 });
        break;
      case 'heal':
        for (const [i, f] of [[0, 523], [1, 659], [2, 784], [3, 1046]]) this.tone(t + i * 0.06, 0.5, { type: 'triangle', f0: f, peak: 0.1 });
        break;
      case 'noFlask':
        this.tone(t, 0.15, { type: 'square', f0: 140, peak: 0.08 });
        break;
      case 'guardBreak':
        this.noise(t, 0.3, { f0: 2000, f1: 300, q: 1, peak: 0.5 });
        this.tone(t, 0.4, { type: 'sawtooth', f0: 200, f1: 60, peak: 0.2 });
        break;
      case 'postureBreak':
        this.tone(t, 0.6, { type: 'triangle', f0: 220, f1: 110, peak: 0.3 });
        for (const f of [1760, 2640]) this.tone(t, 0.9, { f0: f, f1: f * 0.98, peak: 0.08 });
        this.noise(t, 0.25, { f0: 4000, f1: 800, q: 2, peak: 0.4 });
        break;
      case 'peril':
        this.tone(t, 0.25, { type: 'sawtooth', f0: 330, f1: 340, peak: 0.12 });
        this.tone(t + 0.1, 0.3, { type: 'sawtooth', f0: 494, f1: 500, peak: 0.1 });
        break;
      case 'fire':
        this.noise(t, 0.5, { type: 'lowpass', f0: 1500, f1: 300, peak: 0.35, a: 0.03 });
        break;
      case 'arrow':
        this.noise(t, 0.12, { f0: 2500, f1: 4000, q: 4, peak: 0.2 });
        break;
      case 'lightning':
        this.noise(t, 0.4, { type: 'highpass', f0: 1200, f1: 400, peak: 0.6 });
        this.tone(t, 0.5, { type: 'sawtooth', f0: 90, f1: 40, peak: 0.25 });
        break;
      case 'slam':
        this.noise(t, 0.4, { type: 'lowpass', f0: 600, f1: 60, peak: 0.8 });
        this.tone(t, 0.5, { f0: 80, f1: 30, peak: 0.6 });
        break;
      case 'roar':
        this.tone(t, 1.0, { type: 'sawtooth', f0: 110, f1: 70, peak: 0.25, a: 0.08 });
        this.tone(t, 1.0, { type: 'sawtooth', f0: 116, f1: 74, peak: 0.2, a: 0.08 });
        this.noise(t, 1.0, { type: 'lowpass', f0: 800, f1: 200, peak: 0.3, a: 0.1 });
        break;
      case 'blink':
        this.tone(t, 0.25, { f0: 1600, f1: 300, peak: 0.12 });
        break;
      case 'kill':
        this.tone(t, 1.2, { f0: 70, f1: 30, peak: 0.5 });
        this.noise(t, 1.2, { type: 'lowpass', f0: 1200, f1: 80, peak: 0.4, a: 0.02 });
        break;
      case 'death':
        this.tone(t, 2.0, { type: 'triangle', f0: 220, f1: 55, peak: 0.3, a: 0.05 });
        this.tone(t, 2.0, { type: 'triangle', f0: 233, f1: 58, peak: 0.2, a: 0.05 });
        break;
      case 'victory':
        for (const [i, f] of [[0, 392], [1, 523], [2, 659], [3, 784]]) this.tone(t + i * 0.18, 1.2, { type: 'triangle', f0: f, peak: 0.12, a: 0.02 });
        break;
      case 'ui':
        this.tone(t, 0.05, { type: 'triangle', f0: 880, peak: 0.06 });
        break;
      case 'uiOk':
        this.tone(t, 0.12, { type: 'triangle', f0: 660, f1: 990, peak: 0.08 });
        break;
      case 'phase':
        this.tone(t, 1.4, { type: 'sawtooth', f0: 55, f1: 50, peak: 0.3, a: 0.1 });
        this.noise(t, 1.2, { type: 'lowpass', f0: 400, f1: 2000, peak: 0.25, a: 0.4 });
        break;
    }
  }

  // Фоновый гул арены
  startDrone(boss) {
    if (!this.ctx) return;
    this.stopDrone();
    const c = this.ctx;
    const t = c.currentTime;
    const out = c.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(1, t + 3);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = boss ? 520 : 380;
    lp.Q.value = 3;
    lp.connect(out); out.connect(this.mus);
    const lfo = c.createOscillator();
    const lfoG = c.createGain();
    lfo.frequency.value = 0.07;
    lfoG.gain.value = 160;
    lfo.connect(lfoG); lfoG.connect(lp.frequency);
    lfo.start();
    const base = boss ? 49 : 55;
    const oscs = [lfo];
    for (const [m, d] of [[1, 0], [1.5, 3], [2, -4], [boss ? 2.38 : 3, 2]]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = base * m;
      o.detune.value = d;
      const g = c.createGain();
      g.gain.value = 0.18 / m;
      o.connect(g); g.connect(lp);
      o.start();
      oscs.push(o);
    }
    let pulse = null;
    if (boss) {
      // глухой ритм у боссов
      pulse = setInterval(() => {
        if (!this.ctx || this.musicVol <= 0) return;
        const tt = c.currentTime;
        const o = c.createOscillator();
        const g = c.createGain();
        o.frequency.setValueAtTime(70, tt);
        o.frequency.exponentialRampToValueAtTime(35, tt + 0.3);
        g.gain.setValueAtTime(0.0001, tt);
        g.gain.exponentialRampToValueAtTime(0.5, tt + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.4);
        o.connect(g); g.connect(this.mus);
        o.start(tt); o.stop(tt + 0.45);
      }, 1100);
    }
    this.drone = { out, oscs, pulse };
  }

  stopDrone() {
    if (!this.drone || !this.ctx) return;
    const { out, oscs, pulse } = this.drone;
    const t = this.ctx.currentTime;
    out.gain.cancelScheduledValues(t);
    out.gain.setValueAtTime(out.gain.value, t);
    out.gain.exponentialRampToValueAtTime(0.0001, t + 1);
    for (const o of oscs) o.stop(t + 1.1);
    if (pulse) clearInterval(pulse);
    this.drone = null;
  }
}
