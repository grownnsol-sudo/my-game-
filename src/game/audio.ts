class ArcadeAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.32;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.32, this.ctx.currentTime, 0.02);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freqStart), now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(duration: number, filterFreq: number, volume: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start();
  }

  private pitchJitter(): number {
    return 0.92 + Math.random() * 0.16;
  }

  public playJump(): void {
    const j = this.pitchJitter();
    this.playTone(210 * j, 520 * j, 0.16, 'triangle', 0.28);
  }

  public playLand(): void {
    const j = this.pitchJitter();
    this.playTone(130 * j, 58 * j, 0.09, 'sine', 0.22);
  }

  public playDash(): void {
    const j = this.pitchJitter();
    this.playTone(320 * j, 880 * j, 0.18, 'sawtooth', 0.18);
    this.playNoise(0.14, 1800, 0.14);
  }

  public playBlaster(): void {
    const j = this.pitchJitter();
    this.playTone(980 * j, 240 * j, 0.11, 'square', 0.16);
  }

  public playPrism(combo: number): void {
    const semitone = Math.min(12, combo - 1);
    const base = 587.33 * Math.pow(2, semitone / 12) * (0.96 + Math.random() * 0.08);
    this.playTone(base, base * 1.25, 0.12, 'sine', 0.22);
  }

  public playPowerUp(kind: 'shield' | 'boost' | 'multiplier' | 'slow'): void {
    if (kind === 'shield') {
      this.playTone(440, 660, 0.16, 'triangle', 0.26, 0);
      this.playTone(660, 880, 0.22, 'sine', 0.26, 0.07);
    } else if (kind === 'boost') {
      this.playTone(260, 780, 0.26, 'sawtooth', 0.2, 0);
      this.playTone(520, 1040, 0.24, 'triangle', 0.22, 0.05);
    } else if (kind === 'slow') {
      this.playTone(620, 190, 0.28, 'triangle', 0.26, 0);
      this.playTone(410, 140, 0.32, 'sine', 0.22, 0.06);
    } else {
      this.playTone(523.25, 783.99, 0.14, 'triangle', 0.24, 0);
      this.playTone(659.25, 1046.5, 0.18, 'sine', 0.24, 0.06);
      this.playTone(783.99, 1318.5, 0.24, 'sine', 0.24, 0.12);
    }
  }

  public playBoostPad(): void {
    this.playTone(300, 920, 0.22, 'sawtooth', 0.18);
  }

  public playDroneDestroy(): void {
    this.playTone(260, 75, 0.22, 'sawtooth', 0.28);
    this.playNoise(0.2, 1400, 0.26);
  }

  public playDamage(): void {
    this.playTone(150, 42, 0.32, 'sawtooth', 0.38);
    this.playNoise(0.28, 950, 0.34);
  }

  public playAegisAbsorb(): void {
    this.playTone(740, 320, 0.24, 'triangle', 0.3);
    this.playTone(980, 490, 0.18, 'sine', 0.22, 0.04);
  }

  public playTelegraph(): void {
    this.playTone(640, 820, 0.1, 'square', 0.11);
  }

  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, n, 0.28, 'triangle', 0.24, i * 0.08);
    });
  }

  public playDefeat(): void {
    this.playTone(330, 220, 0.22, 'sawtooth', 0.24, 0);
    this.playTone(220, 110, 0.38, 'sawtooth', 0.24, 0.18);
  }
}

export const arcadeAudio = new ArcadeAudioEngine();
