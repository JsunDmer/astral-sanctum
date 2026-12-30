/**
 * 音乐与音效引擎（4 声部大厅混响古典交响合成器 + 外部 MP3/OGG 无缝覆盖 + 程序化战斗 SFX）：
 * - 4 套 64 步完整 A-B-A' 曲式主题：title_hub（圣殿大厅）/ sanctum_map（高塔探索）/ battle_normal（战术战斗）/ battle_boss（史诗 Boss 战）
 * - 母带链路：温暖低通 → 程序化教堂卷积混响（Stereo Hall IR）→ DynamicsCompressor 压限，告别电子生硬感
 * - 战斗情绪自适应：四重连携 / Boss 狂暴 / 低血时自动提升打击乐与高音旋律能量
 * - 支持独立调节 BGM / SFX 音量并持久化；若 public/assets/bgm/{theme}.ogg|.mp3 存在则自动解码无缝替换合成器
 */
const LS_KEY = 'sizilian.sfx.v1';
const VOL_KEY = 'sizilian.vol.v1';

function readMuted(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(LS_KEY) === '1';
  } catch {
    return false;
  }
}

function readVolumes(): { bgm: number; sfx: number } {
  try {
    if (typeof localStorage === 'undefined') return { bgm: 0.48, sfx: 0.75 };
    const raw = localStorage.getItem(VOL_KEY);
    if (!raw) return { bgm: 0.48, sfx: 0.75 };
    const p = JSON.parse(raw) as Partial<{ bgm: number; sfx: number }>;
    return {
      bgm: typeof p.bgm === 'number' ? Math.max(0, Math.min(1, p.bgm)) : 0.48,
      sfx: typeof p.sfx === 'number' ? Math.max(0, Math.min(1, p.sfx)) : 0.75,
    };
  } catch {
    return { bgm: 0.48, sfx: 0.75 };
  }
}

type OscType = OscillatorType;
export type BgmTheme = 'none' | 'title_hub' | 'sanctum_map' | 'battle_normal' | 'battle_boss';

/** 音名 → 频率表（标准 A4 = 440Hz） */
const N: Record<string, number> = {
  E2: 82.41, F2: 87.31, G2: 98.00, A2: 110.00, Bb2: 116.54, B2: 123.47,
  C3: 130.81, D3: 146.83, Eb3: 155.56, E3: 164.81, F3: 174.61, G3: 196.00, A3: 220.00, Bb3: 233.08, B3: 246.94,
  C4: 261.63, Cs4: 277.18, D4: 293.66, Eb4: 311.13, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.00, Gs4: 415.30, A4: 440.00, Bb4: 466.16, B4: 493.88,
  C5: 523.25, Cs5: 554.37, D5: 587.33, Eb5: 622.25, E5: 659.25, F5: 698.46, Fs5: 739.99, G5: 783.99, A5: 880.00, Bb5: 932.33, B5: 987.77, C6: 1046.5,
};

interface ScoreBar {
  /** 和弦根音与三/五/七音（供温暖弦乐 Pad 铺底 + 古竖琴琶音） */
  chord: string[];
  /** 低音大提琴 / 定音鼓根音 */
  bass: string;
  /** 本小节 4 拍（或 8 个八分音符）主旋律，'' 表示休止或延音 */
  lead: string[];
  /** 本小节打击乐强弱分布（0=无, 1=轻, 2=强） */
  perc?: number[];
}

interface ThemeScore {
  /** 每步（八分音符）时长（毫秒） */
  stepMs: number;
  /** 每小节步数（固定 8 步 = 4/4 拍八分音符） */
  bars: ScoreBar[];
  harpGain: number;
  padGain: number;
  leadGain: number;
  leadWave: OscType;
  percGain: number;
}

/** 4 套 8~16 小节（64~128 步）完整 A-B-A' 乐章 */
const SCORES: Record<Exclude<BgmTheme, 'none'>, ThemeScore> = {
  // 1) 标题 / 大厅：D 多利亚调式 · 圣洁温润古竖琴与远景长笛（8 小节 64 步）
  title_hub: {
    stepMs: 320,
    harpGain: 0.14, padGain: 0.085, leadGain: 0.11, leadWave: 'sine', percGain: 0.02,
    bars: [
      { bass: 'D3',  chord: ['D4', 'F4', 'A4', 'C5'],  lead: ['A4', '', '', 'G4', 'F4', '', 'E4', ''] },
      { bass: 'Bb2', chord: ['D4', 'F4', 'Bb4', 'D5'], lead: ['D4', '', 'F4', '', 'A4', '', '', ''] },
      { bass: 'C3',  chord: ['C4', 'E4', 'G4', 'C5'],  lead: ['G4', '', 'A4', 'G4', 'E4', '', 'C4', ''] },
      { bass: 'A2',  chord: ['C4', 'E4', 'A4', 'C5'],  lead: ['E4', '', '', '', '', '', 'D4', 'E4'] },
      { bass: 'F2',  chord: ['F4', 'A4', 'C5', 'E5'],  lead: ['F4', '', 'A4', '', 'C5', '', 'A4', 'G4'] },
      { bass: 'G2',  chord: ['D4', 'G4', 'B4', 'D5'],  lead: ['B4', '', '', 'A4', 'G4', '', 'F4', ''] },
      { bass: 'Bb2', chord: ['D4', 'F4', 'A4', 'D5'],  lead: ['A4', '', 'G4', 'F4', 'E4', '', 'D4', ''] },
      { bass: 'A2',  chord: ['Cs4', 'E4', 'A4', 'E5'], lead: ['E4', '', '', '', 'A4', '', '', ''] },
    ],
  },
  // 2) 星穹圣殿高塔地图 / 商店：A 小调神秘拨弦鲁特琴与钟磬（8 小节 64 步）
  sanctum_map: {
    stepMs: 280,
    harpGain: 0.15, padGain: 0.075, leadGain: 0.095, leadWave: 'triangle', percGain: 0.05,
    bars: [
      { bass: 'A2', chord: ['A3', 'C4', 'E4', 'B4'],  lead: ['E5', '', '', 'C5', 'B4', '', 'A4', ''], perc: [1, 0, 0, 0, 1, 0, 0, 0] },
      { bass: 'F2', chord: ['A3', 'C4', 'F4', 'A4'],  lead: ['C5', '', 'B4', '', 'A4', '', '', ''],   perc: [1, 0, 0, 0, 0, 0, 1, 0] },
      { bass: 'G2', chord: ['B3', 'D4', 'G4', 'B4'],  lead: ['B4', '', 'D5', '', 'G4', '', 'A4', ''], perc: [1, 0, 0, 0, 1, 0, 0, 0] },
      { bass: 'E2', chord: ['B3', 'E4', 'Gs4', 'B4'], lead: ['Gs4', '', '', '', 'B4', '', '', ''],    perc: [1, 0, 0, 0, 0, 0, 1, 0] },
      { bass: 'A2', chord: ['C4', 'E4', 'A4', 'C5'],  lead: ['A4', '', 'C5', 'E5', 'D5', '', 'C5', ''], perc: [1, 0, 0, 0, 1, 0, 0, 0] },
      { bass: 'D3', chord: ['D4', 'F4', 'A4', 'D5'],  lead: ['D5', '', '', 'C5', 'A4', '', 'F4', ''], perc: [1, 0, 0, 0, 0, 0, 1, 0] },
      { bass: 'F2', chord: ['C4', 'F4', 'A4', 'C5'],  lead: ['E4', '', 'F4', 'A4', 'G4', '', 'E4', ''], perc: [1, 0, 0, 0, 1, 0, 0, 0] },
      { bass: 'E2', chord: ['B3', 'E4', 'Gs4', 'E5'], lead: ['E4', '', '', '', '', '', '', ''],       perc: [2, 0, 0, 0, 0, 0, 1, 0] },
    ],
  },
  // 3) 普通层战斗：D 小调英雄弦乐行进 · 紧促 Ostinato + 明亮副歌（8 小节 64 步）
  battle_normal: {
    stepMs: 215,
    harpGain: 0.14, padGain: 0.08, leadGain: 0.13, leadWave: 'triangle', percGain: 0.12,
    bars: [
      { bass: 'D3',  chord: ['D4', 'F4', 'A4', 'D5'],  lead: ['D5', '', 'F5', 'E5', 'D5', '', 'A4', 'C5'], perc: [2, 0, 1, 0, 2, 0, 1, 1] },
      { bass: 'Bb2', chord: ['D4', 'F4', 'Bb4', 'D5'], lead: ['Bb4', '', 'D5', '', 'C5', '', 'Bb4', 'A4'], perc: [2, 0, 1, 0, 2, 0, 1, 0] },
      { bass: 'C3',  chord: ['C4', 'E4', 'G4', 'C5'],  lead: ['G4', '', 'C5', 'D5', 'E5', '', 'C5', ''],   perc: [2, 0, 1, 0, 2, 0, 1, 1] },
      { bass: 'A2',  chord: ['Cs4', 'E4', 'A4', 'E5'], lead: ['A4', '', '', 'G4', 'A4', '', 'Cs5', ''],    perc: [2, 0, 1, 1, 2, 1, 1, 1] },
      { bass: 'D3',  chord: ['D4', 'F4', 'A4', 'F5'],  lead: ['F5', '', 'G5', 'F5', 'E5', '', 'D5', 'C5'], perc: [2, 0, 1, 0, 2, 0, 1, 1] },
      { bass: 'G2',  chord: ['D4', 'G4', 'Bb4', 'D5'], lead: ['D5', '', 'Bb4', '', 'G4', '', 'A4', 'Bb4'], perc: [2, 0, 1, 0, 2, 0, 1, 0] },
      { bass: 'Bb2', chord: ['F4', 'Bb4', 'D5', 'F5'], lead: ['C5', '', 'D5', 'C5', 'Bb4', '', 'A4', 'G4'], perc: [2, 0, 1, 0, 2, 0, 1, 1] },
      { bass: 'A2',  chord: ['E4', 'A4', 'Cs5', 'E5'], lead: ['A4', '', 'Cs5', 'E5', 'A5', '', '', ''],    perc: [2, 1, 1, 0, 2, 1, 2, 1] },
    ],
  },
  // 4) 精英 / 中 Boss / 20 层深渊之主：E 弗里吉亚史诗强音交响（8 小节 64 步）
  battle_boss: {
    stepMs: 185,
    harpGain: 0.15, padGain: 0.10, leadGain: 0.145, leadWave: 'sawtooth', percGain: 0.16,
    bars: [
      { bass: 'E2', chord: ['E4', 'G4', 'B4', 'E5'],  lead: ['E5', '', 'F5', 'E5', 'D5', '', 'B4', 'E5'], perc: [2, 1, 2, 0, 2, 1, 2, 1] },
      { bass: 'F2', chord: ['F4', 'A4', 'C5', 'F5'],  lead: ['F5', '', 'E5', 'D5', 'C5', '', 'A4', ''],   perc: [2, 0, 2, 1, 2, 0, 2, 1] },
      { bass: 'G2', chord: ['G4', 'B4', 'D5', 'G5'],  lead: ['G5', '', 'F5', 'E5', 'D5', '', 'B4', 'D5'], perc: [2, 1, 2, 0, 2, 1, 2, 1] },
      { bass: 'E2', chord: ['E4', 'Gs4', 'B4', 'E5'], lead: ['E5', '', '', 'B4', 'E5', '', 'Gs5', ''],    perc: [2, 1, 1, 1, 2, 1, 2, 2] },
      { bass: 'A2', chord: ['A4', 'C5', 'E5', 'A5'],  lead: ['A5', '', 'G5', 'F5', 'E5', '', 'C5', 'E5'], perc: [2, 1, 2, 0, 2, 1, 2, 1] },
      { bass: 'F2', chord: ['F4', 'A4', 'C5', 'F5'],  lead: ['F5', '', 'D5', '', 'C5', '', 'B4', 'A4'],   perc: [2, 0, 2, 1, 2, 0, 2, 1] },
      { bass: 'B2', chord: ['Fs4', 'B4', 'D5', 'Fs5'], lead: ['B4', '', 'D5', 'Fs5', 'G5', '', 'Fs5', 'E5'], perc: [2, 1, 2, 0, 2, 1, 2, 1] },
      { bass: 'E2', chord: ['E4', 'B4', 'E5', 'G5'],  lead: ['E5', '', 'B4', 'E5', 'B5', '', '', ''],     perc: [2, 1, 2, 1, 2, 2, 2, 2] },
    ],
  },
};

/** 生成程序化音乐厅立体声脉冲响应（2.0 秒自然衰减，让古典乐器充满圣殿空间感） */
function createHallIR(ac: AudioContext, seconds = 1.9, decay = 2.8): AudioBuffer {
  const len = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, decay);
      // 轻微高频软化，避免白噪混响刺耳
      const n = (Math.random() * 2 - 1) * env;
      data[i] = i > 0 ? data[i - 1] * 0.35 + n * 0.65 : n;
    }
  }
  return buf;
}

class Sfx {
  private ac: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmDry: GainNode | null = null;
  private bgmSynthGain: GainNode | null = null;

  private bgmTheme: BgmTheme = 'none';
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private intensity = 0; // 0 = 常态, 1 = 连携/Boss 低血/狂暴高能层

  // 外部音频文件覆盖缓存（支持直接放 public/assets/bgm/{theme}.ogg 或 .mp3）
  private extBuffers = new Map<string, AudioBuffer | null>();
  private extProbed = new Set<string>();
  private extSource: AudioBufferSourceNode | null = null;
  private extGain: GainNode | null = null;

  muted = readMuted();
  bgmVol = readVolumes().bgm;
  sfxVol = readVolumes().sfx;

  private writeVol(): void {
    try { localStorage.setItem(VOL_KEY, JSON.stringify({ bgm: this.bgmVol, sfx: this.sfxVol })); } catch { /* 忽略 */ }
  }

  private applyGains(): void {
    if (!this.ac || !this.master) return;
    const t = this.ac.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.44, t, 0.02);
    if (this.sfxGain) this.sfxGain.gain.setTargetAtTime(this.sfxVol, t, 0.02);
    if (this.bgmGain) this.bgmGain.gain.setTargetAtTime(this.bgmVol * 0.56, t, 0.03);
  }

  setBgmVol(v: number): void {
    this.bgmVol = Math.max(0, Math.min(1, v));
    if (this.bgmVol > 0 && this.muted) this.muted = false;
    this.writeVol();
    this.applyGains();
  }

  setSfxVol(v: number): void {
    this.sfxVol = Math.max(0, Math.min(1, v));
    if (this.sfxVol > 0 && this.muted) this.muted = false;
    this.writeVol();
    this.applyGains();
  }

  /** 动态战斗情绪强度（0..1）：四重连携或 Boss 危机阶段提升编曲张力 */
  setIntensity(level: number): void {
    this.intensity = Math.max(0, Math.min(1, level));
  }

  /** 首次用户手势调用；已创建则仅恢复上下文 */
  unlock(): void {
    if (this.ac) {
      if (this.ac.state === 'suspended') void this.ac.resume();
      this.ensureBgmLoop();
      return;
    }
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ac = new Ctor();
      this.ac = ac;

      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 3;
      comp.connect(ac.destination);

      this.master = ac.createGain();
      this.master.gain.value = this.muted ? 0 : 0.44;
      this.master.connect(comp);

      this.sfxGain = ac.createGain();
      this.sfxGain.gain.value = this.sfxVol;
      this.sfxGain.connect(this.master);

      // BGM 总线：温暖低通 + 干声/大厅混响并联
      this.bgmGain = ac.createGain();
      this.bgmGain.gain.value = this.bgmVol * 0.56;
      this.bgmGain.connect(this.master);

      const warmth = ac.createBiquadFilter();
      warmth.type = 'lowpass';
      warmth.frequency.value = 3600;
      warmth.Q.value = 0.6;
      warmth.connect(this.bgmGain);

      this.bgmDry = ac.createGain();
      this.bgmDry.gain.value = 0.78;
      this.bgmDry.connect(warmth);

      // 圣殿大厅卷积混响支路
      const conv = ac.createConvolver();
      conv.buffer = createHallIR(ac);
      const wet = ac.createGain();
      wet.gain.value = 0.34;
      conv.connect(wet).connect(warmth);

      this.bgmSynthGain = ac.createGain();
      this.bgmSynthGain.gain.value = 1;
      this.bgmSynthGain.connect(this.bgmDry);
      this.bgmSynthGain.connect(conv);

      this.ensureBgmLoop();
    } catch {
      this.ac = null;
    }
  }

  /** 切换背景音乐主题（含 0.65s 交叉淡入淡出；支持外部 /assets/bgm/{theme}.ogg|.mp3 无缝覆盖） */
  setBgm(theme: BgmTheme): void {
    if (this.bgmTheme === theme) return;
    this.bgmTheme = theme;
    this.bgmStep = 0;

    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.fadeOutExternal();

    if (theme === 'none') return;
    // 合成器总线先轻落再淡入，避免切曲突兀
    if (this.ac && this.bgmSynthGain) {
      const t = this.ac.currentTime;
      this.bgmSynthGain.gain.cancelScheduledValues(t);
      this.bgmSynthGain.gain.setValueAtTime(0.05, t);
      this.bgmSynthGain.gain.linearRampToValueAtTime(1, t + 0.65);
    }
    this.ensureBgmLoop();
    void this.tryLoadExternalBgm(theme);
  }

  private fadeOutExternal(): void {
    if (!this.extSource || !this.extGain || !this.ac) return;
    const src = this.extSource;
    const g = this.extGain;
    const t = this.ac.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setTargetAtTime(0.0001, t, 0.18);
    window.setTimeout(() => { try { src.stop(); src.disconnect(); } catch { /* 忽略 */ } }, 650);
    this.extSource = null;
    this.extGain = null;
  }

  /** 检测 public/assets/bgm/{theme}.ogg 或 .mp3；存在则无缝解码接管 BGM */
  private async tryLoadExternalBgm(theme: Exclude<BgmTheme, 'none'>): Promise<void> {
    if (typeof fetch === 'undefined' || !this.ac) return;
    if (this.extBuffers.has(theme)) {
      const cached = this.extBuffers.get(theme);
      if (cached && this.bgmTheme === theme) this.playExternalBuffer(cached);
      return;
    }
    if (this.extProbed.has(theme)) return;
    this.extProbed.add(theme);
    for (const ext of ['ogg', 'mp3']) {
      try {
        const res = await fetch(`/assets/bgm/${theme}.${ext}`);
        if (!res.ok) continue;
        const ct = res.headers.get('content-type') ?? '';
        if (!ct.startsWith('audio/') && !ct.includes('octet-stream')) continue;
        const arr = await res.arrayBuffer();
        const decoded = await this.ac.decodeAudioData(arr);
        this.extBuffers.set(theme, decoded);
        if (this.bgmTheme === theme) this.playExternalBuffer(decoded);
        return;
      } catch {
        // 无外部音频文件：静默保留交响合成器播放
      }
    }
    this.extBuffers.set(theme, null);
  }

  private playExternalBuffer(buf: AudioBuffer): void {
    if (!this.ac || !this.bgmGain) return;
    // 停止合成器计时器并平滑淡入真实音频
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.fadeOutExternal();
    const src = this.ac.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = this.ac.createGain();
    const t = this.ac.currentTime;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(1.0, t + 0.75);
    src.connect(g).connect(this.bgmGain);
    src.start(t);
    this.extSource = src;
    this.extGain = g;
  }

  private ensureBgmLoop(): void {
    if (typeof window === 'undefined' || this.bgmTheme === 'none' || !this.ac || !this.bgmSynthGain) return;
    if (this.extSource) return; // 外部音频正在播放
    if (this.bgmTimer !== null) return;
    const score = SCORES[this.bgmTheme];
    this.bgmTimer = window.setInterval(() => {
      if (!this.ready || !this.bgmSynthGain || this.bgmTheme === 'none' || this.extSource) return;
      const sc = SCORES[this.bgmTheme];
      const totalSteps = sc.bars.length * 8;
      const step = this.bgmStep++ % totalSteps;
      const bar = sc.bars[Math.floor(step / 8)];
      const beat = step % 8;
      const dur = sc.stepMs / 1000;

      // 1) 每小节首拍：温暖弦乐 Pad 和弦长音（带柔和起音与衰减）
      if (beat === 0) {
        const chordDur = dur * 8.2;
        for (const nm of bar.chord.slice(0, 3)) {
          const f = N[nm];
          if (f) this.playPad(f * 0.5, chordDur, sc.padGain * (1 + this.intensity * 0.18));
        }
        const bf = N[bar.bass];
        if (bf) this.playPad(bf, chordDur, sc.padGain * 1.25);
      }

      // 2) 古典竖琴 / 鲁特琴分解琶音（每步拨弦）
      const arpPattern = [0, 1, 2, 3, 2, 1, 3, 2];
      const harpNote = bar.chord[arpPattern[beat] % bar.chord.length];
      if (harpNote && N[harpNote]) {
        const vel = beat % 2 === 0 ? 1.0 : 0.72;
        this.playHarp(N[harpNote], dur * 2.4, sc.harpGain * vel);
      }

      // 3) 表达性主旋律（长笛/双簧管/史诗铜管质感 + 轻柔颤音）
      const leadNm = bar.lead[beat];
      if (leadNm && N[leadNm]) {
        // 向前看有几个休止格来决定自然延音长度
        let hold = 1;
        while (beat + hold < 8 && !bar.lead[beat + hold] && hold < 3) hold++;
        const boost = 1 + this.intensity * 0.25;
        this.playLead(N[leadNm], dur * (hold + 0.55), sc.leadWave, sc.leadGain * boost);
      }

      // 4) 定音鼓与古典打击乐（战斗/情绪高涨时自动增强）
      const pVal = bar.perc?.[beat] ?? (this.intensity > 0.5 && beat % 2 === 0 ? 1 : 0);
      if (pVal > 0 && sc.percGain > 0) {
        const mult = (pVal === 2 ? 1.0 : 0.52) * (1 + this.intensity * 0.45);
        if (beat === 0 || beat === 4) {
          this.playTimpani(N[bar.bass] ?? 98, sc.percGain * mult);
        } else {
          this.playSoftBrush(sc.percGain * mult * 0.55);
        }
      }
    }, score.stepMs);
  }

  /** 温暖弦乐 Pad：轻度失谐双振荡器 + 慢起音，柔和不刺耳 */
  private playPad(freq: number, dur: number, gain: number): void {
    if (!this.ac || !this.bgmSynthGain) return;
    const ac = this.ac, t0 = ac.currentTime;
    const osc = ac.createOscillator();
    const lp = ac.createBiquadFilter();
    const g = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t0);
    lp.type = 'lowpass';
    lp.frequency.value = 950;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.24);
    g.gain.setValueAtTime(gain * 0.85, t0 + Math.max(0.28, dur - 0.35));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(lp).connect(g).connect(this.bgmSynthGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.04);
  }

  /** 古典竖琴拨弦：基音 + 柔和泛音 + 指数自然衰减 */
  private playHarp(freq: number, dur: number, gain: number): void {
    if (!this.ac || !this.bgmSynthGain) return;
    const ac = this.ac, t0 = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.bgmSynthGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  /** 抒情/史诗主旋律（带轻柔滤波与呼吸感包络） */
  private playLead(freq: number, dur: number, wave: OscType, gain: number): void {
    if (!this.ac || !this.bgmSynthGain) return;
    const ac = this.ac, t0 = ac.currentTime;
    const osc = ac.createOscillator();
    const lfo = ac.createOscillator();
    const lfoG = ac.createGain();
    const lp = ac.createBiquadFilter();
    const g = ac.createGain();

    osc.type = wave;
    osc.frequency.setValueAtTime(freq, t0);
    // 细微自然颤音（5.2Hz，±2.5Hz）
    lfo.frequency.value = 5.2;
    lfoG.gain.value = wave === 'sawtooth' ? 3.2 : 2.0;
    lfo.connect(lfoG).connect(osc.frequency);

    lp.type = 'lowpass';
    lp.frequency.value = wave === 'sawtooth' ? 1850 + this.intensity * 700 : 2800;
    lp.Q.value = 1.0;

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.035);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(lp).connect(g).connect(this.bgmSynthGain);
    osc.start(t0);
    lfo.start(t0);
    osc.stop(t0 + dur + 0.04);
    lfo.stop(t0 + dur + 0.04);
  }

  /** 古典定音鼓（低频温暖共鸣） */
  private playTimpani(freq: number, gain: number): void {
    if (!this.ac || !this.bgmSynthGain) return;
    const ac = this.ac, t0 = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'sine';
    const base = Math.max(55, Math.min(130, freq));
    osc.frequency.setValueAtTime(base * 1.18, t0);
    osc.frequency.exponentialRampToValueAtTime(base * 0.85, t0 + 0.24);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain * 1.35, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
    osc.connect(g).connect(this.bgmSynthGain);
    osc.start(t0);
    osc.stop(t0 + 0.3);
  }

  /** 轻柔军鼓刷奏（高通带通短噪声） */
  private playSoftBrush(gain: number): void {
    if (!this.ac || !this.bgmSynthGain) return;
    const ac = this.ac, t0 = ac.currentTime;
    const len = Math.max(1, Math.floor(ac.sampleRate * 0.055));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource();
    src.buffer = buf;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600;
    bp.Q.value = 1.4;
    const g = ac.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.055);
    src.connect(bp).connect(g).connect(this.bgmSynthGain);
    src.start(t0);
  }

  /** 切换静音，返回新状态（true=静音） */
  toggle(): boolean {
    this.muted = !this.muted;
    try { localStorage.setItem(LS_KEY, this.muted ? '1' : '0'); } catch { /* 忽略 */ }
    this.applyGains();
    return this.muted;
  }

  private get ready(): boolean {
    return !!this.ac && !!this.master && !this.muted && this.ac.state === 'running';
  }

  /** 单音：可滑音 + 指数衰减包络 */
  private tone(freq: number, dur: number, opts: { to?: number; type?: OscType; gain?: number; delay?: number } = {}): void {
    if (!this.ready || !this.sfxGain) return;
    const ac = this.ac!, t0 = ac.currentTime + (opts.delay ?? 0);
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.25, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.sfxGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  /** 噪声：带通扫频，用于打击/爆裂 */
  private noise(dur: number, opts: { gain?: number; from?: number; to?: number; delay?: number } = {}): void {
    if (!this.ready || !this.sfxGain) return;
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
    src.connect(bp).connect(g).connect(this.sfxGain);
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
    [392, 523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.24, { type: 'triangle', gain: 0.16, delay: i * 0.1 }));
  }
  defeat(): void {
    [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.3, { type: 'sawtooth', gain: 0.1, delay: i * 0.14 }));
  }

  // ── 战斗 ──
  attack(): void { this.noise(0.07, { gain: 0.1, from: 1400, to: 500 }); }
  magic(): void {
    this.tone(520, 0.18, { to: 1180, type: 'sine', gain: 0.14 });
    this.tone(780, 0.16, { to: 1560, type: 'triangle', gain: 0.10, delay: 0.04 });
  }
  buff(): void {
    this.tone(440, 0.14, { to: 660, type: 'triangle', gain: 0.13 });
    this.tone(660, 0.18, { to: 880, type: 'sine', gain: 0.11, delay: 0.05 });
  }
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
  burst(): void {
    [440, 554.37, 659.25, 880].forEach((f, i) => this.tone(f, 0.28, { type: 'triangle', gain: 0.14, delay: i * 0.035 }));
    this.noise(0.18, { gain: 0.12, from: 1600, to: 420, delay: 0.04 });
  }
  death(): void { this.tone(160, 0.2, { to: 60, type: 'sawtooth', gain: 0.12 }); }
}

export const sfx = new Sfx();
