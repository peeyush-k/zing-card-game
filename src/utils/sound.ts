// Lightweight Web Audio API sound effects (zero external assets required)
class ZingSound {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensure(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gain = 0.08,
    slideTo?: number,
    delay = 0
  ): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playCard(): void {
    this.tone(300, 0.08, 'triangle', 0.09, 520);
  }

  counter(): void {
    this.tone(523, 0.09, 'sawtooth', 0.06, 659);
    this.tone(784, 0.14, 'triangle', 0.09, 1046, 0.06);
  }

  draw(): void {
    this.tone(240, 0.07, 'sine', 0.07, 170);
  }

  penalty(): void {
    this.tone(190, 0.16, 'sawtooth', 0.08, 110);
    this.tone(150, 0.22, 'sawtooth', 0.07, 85, 0.1);
  }

  skip(): void {
    this.tone(420, 0.12, 'square', 0.045, 220);
  }

  reverse(): void {
    this.tone(360, 0.09, 'triangle', 0.07, 540);
    this.tone(540, 0.09, 'triangle', 0.07, 360, 0.08);
  }

  zing(): void {
    this.tone(587, 0.12, 'triangle', 0.1);
    this.tone(880, 0.18, 'triangle', 0.11, 1175, 0.07);
  }

  caught(): void {
    this.tone(330, 0.12, 'sawtooth', 0.08, 220);
    this.tone(220, 0.2, 'sawtooth', 0.09, 140, 0.11);
  }

  win(): void {
    [523, 659, 784, 1046].forEach((f, idx) => {
      this.tone(f, 0.26, 'triangle', 0.1, undefined, idx * 0.09);
    });
  }

  yourTurn(): void {
    this.tone(587, 0.09, 'sine', 0.065, 784);
    this.tone(880, 0.14, 'triangle', 0.06, undefined, 0.07);
  }

  tick(): void {
    this.tone(660, 0.05, 'square', 0.03);
  }
}

export const sound = new ZingSound();
