/**
 * 程序化音效（WebAudio 合成，零外部素材）。
 * 浏览器自动播放策略：首次 pointerdown/keydown 时 unlock()。
 * 静音状态持久化（M 键切换）；无 AudioContext 环境（Node/老浏览器）全部为空操作。
 */
const LS_KEY = 'sizilian.sfx.v1';

function readMuted(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(LS_KEY) === '1';
  } catch {
    return false;
  }
}

type OscType = OscillatorType;

class Sfx {
  private ac: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = readMuted();

  /** 首次用户手势调用；已创建则仅恢复上下文 */
  unlock(): void {
    if (this.ac) {
      if (this.ac.state === 'suspended') void this.ac.resume();
      return;
    }
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ac = new Ctor();
      this.master = this.ac.createGain();
      this.master.gain.value = this.muted ? 0 : 0.32;
      this.master.connect(this.ac.destination);
    } catch {
      this.ac = null;
    }
  }

  /** 切换静音，返回新状态（true=静音） */
  toggle(): boolean {
    this.muted = !this.muted;
    try { localStorage.setItem(LS_KEY, this.muted ? '1' : '0'); } catch { /* 忽略 */ }
    if (this.master && this.ac) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.32, this.ac.currentTime, 0.01);
    }
    return this.muted;
  }

  private get ready(): boolean {
    return !!this.ac && !!this.master && !this.muted && this.ac.state === 'running';
  }

  /** 单音：可滑音 + 指数衰减包络 */
  private tone(freq: number, dur: number, opts: { to?: number; type?: OscType; gain?: number; delay?: number } = {}): void {
    if (!this.ready) return;
    const ac = this.ac!, t0 = ac.currentTime + (opts.delay ?? 0);
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.25, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master!);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  /** 噪声：带通扫频，用于打击/爆裂 */
  private noise(dur: number, opts: { gain?: number; from?: number; to?: number; delay?: number } = {}): void {
    if (!this.ready) return;
    const ac = this.ac!, t0 = ac.currentTime + (opts.delay ?? 0);
    const len = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource();
    src.buffer = buf;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(opts.from ?? 900, t0);
    bp.frequency.exponentialRampToValueAtTime(Math.max(40, opts.to ?? 300), t0 + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(opts.gain ?? 0.2, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(bp).connect(g).connect(this.master!);
    src.start(t0);
  }

  // ── 界面 ──
  ui(): void { this.tone(920, 0.05, { to: 720, type: 'triangle', gain: 0.12 }); }
  back(): void { this.tone(520, 0.08, { to: 380, type: 'triangle', gain: 0.14 }); }
  deny(): void { this.tone(220, 0.1, { to: 160, type: 'sawtooth', gain: 0.1 }); }
  coin(): void {
    this.tone(880, 0.08, { type: 'triangle', gain: 0.16 });
    this.tone(1320, 0.14, { type: 'triangle', gain: 0.14, delay: 0.07 });
  }
  pull(): void {
    this.noise(0.35, { gain: 0.1, from: 300, to: 2400 });
    this.tone(330, 0.3, { to: 990, type: 'sine', gain: 0.1 });
  }
  levelup(): void {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.16, { type: 'triangle', gain: 0.16, delay: i * 0.09 }));
  }
  transferSfx(): void {
    [392, 494, 587, 784].forEach((f, i) => this.tone(f, 0.5, { type: 'sine', gain: 0.12, delay: i * 0.03 }));
    this.noise(0.5, { gain: 0.06, from: 1800, to: 300 });
  }
  victory(): void {
    [392, 523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.22, { type: 'triangle', gain: 0.16, delay: i * 0.1 }));
  }
  defeat(): void {
    [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.3, { type: 'sawtooth', gain: 0.1, delay: i * 0.14 }));
  }

  // ── 战斗 ──
  attack(): void { this.noise(0.07, { gain: 0.1, from: 1400, to: 500 }); }
  bossAttack(): void { this.noise(0.12, { gain: 0.16, from: 700, to: 180 }); this.tone(140, 0.12, { to: 90, type: 'sawtooth', gain: 0.1 }); }
  hitBoss(): void { this.tone(170, 0.09, { to: 110, type: 'sine', gain: 0.18 }); this.noise(0.05, { gain: 0.1, from: 900, to: 400 }); }
  hurt(): void { this.tone(210, 0.12, { to: 90, type: 'sawtooth', gain: 0.12 }); }
  heal(): void { this.tone(660, 0.18, { to: 880, type: 'sine', gain: 0.1 }); }
  comboTag(tag: string): void {
    const f = tag === 'break' ? 330 : tag === 'topple' ? 440 : 554;
    this.tone(f, 0.1, { to: f * 1.5, type: 'square', gain: 0.1 });
    this.tone(f * 2, 0.14, { type: 'triangle', gain: 0.08, delay: 0.04 });
  }
  smash(): void {
    this.tone(100, 0.28, { to: 45, type: 'sine', gain: 0.28 });
    this.noise(0.22, { gain: 0.2, from: 2000, to: 150 });
    this.tone(1568, 0.2, { type: 'triangle', gain: 0.1, delay: 0.03 });
  }
  switchIn(): void { this.tone(740, 0.09, { to: 980, type: 'triangle', gain: 0.1 }); }
  death(): void { this.tone(160, 0.2, { to: 60, type: 'sawtooth', gain: 0.12 }); }
}

export const sfx = new Sfx();
