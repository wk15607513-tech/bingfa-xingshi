// ============================================================================
// 过程化古风战争音效引擎 (Web Audio API · 零外部音频依赖)
// 合成：秦汉战鼓、青铜编钟 UI、号角出征、戈矛金铁交鸣、弩箭破空、投石重击、
//       火攻烈焰、抽卡玉磬、阵前叛变丧钟
// ============================================================================

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  /** 青铜编钟清脆按键音 */
  public playChime(pitch = 523.25): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const harmonic = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    harmonic.type = 'sine';
    osc.frequency.setValueAtTime(pitch, now);
    harmonic.frequency.setValueAtTime(pitch * 2.756, now); // 青铜钟泛音比
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.42);
    osc.connect(gain);
    harmonic.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    harmonic.start(now);
    osc.stop(now + 0.45);
    harmonic.stop(now + 0.45);
  }

  /** 秦汉牛皮战鼓 */
  public playWarDrum(intensity = 1.0): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118 * intensity, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.24);
    gain.gain.setValueAtTime(0.28 * Math.min(1.2, intensity), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  /** 出征铜角长鸣 */
  public playHorn(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(174.6, now);
    osc.frequency.linearRampToValueAtTime(220, now + 0.22);
    osc.frequency.setValueAtTime(220, now + 0.55);
    osc2.frequency.setValueAtTime(174.6 * 1.5, now);
    osc2.frequency.linearRampToValueAtTime(220 * 1.5, now + 0.22);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.linearRampToValueAtTime(1150, now + 0.28);
    filter.frequency.linearRampToValueAtTime(520, now + 0.72);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.82);
    osc2.stop(now + 0.82);
  }

  /** 金铁交鸣（肉搏/伏击） */
  public playClash(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.14);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const bandpass = this.ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(2400 + Math.random() * 900, now);
    bandpass.Q.value = 4.5;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    noise.connect(bandpass);
    bandpass.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
  }

  /** 投石车/火攻爆炸轰鸣 */
  public playSiegeImpact(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.45);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(340, now);
    lp.frequency.exponentialRampToValueAtTime(75, now + 0.42);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    noise.connect(lp);
    lp.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
    this.playWarDrum(0.85);
  }

  /** 抽卡名将降临玉磬三连音 */
  public playGachaReveal(isSSR: boolean): void {
    if (this.muted) return;
    const notes = isSSR ? [392, 493.88, 587.33, 783.99] : [329.63, 392, 523.25];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playChime(n), idx * 115);
    });
  }

  /** 叛变/破约/伏击警报铜锣 */
  public playAlertGong(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = [146.8, 219.5, 311.1, 466.2];
    freqs.forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.94, now + 1.1);
      gain.gain.setValueAtTime(0.08 / (idx + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 1.15);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 1.2);
    });
  }
}

export const audioEngine = new AudioEngine();
