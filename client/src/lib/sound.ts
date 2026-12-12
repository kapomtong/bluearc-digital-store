class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === "undefined") return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private tone(freq: number, duration: number, type: OscillatorType = "sine", gainVal = 0.06, delay = 0) {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const start = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(gainVal, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    } catch {
    }
  }

  playClick() {
    this.tone(620, 0.05, "triangle", 0.04);
  }

  playTick() {
    this.tone(920, 0.035, "sine", 0.045);
  }

  playCoinFlip() {
    this.tone(1100, 0.08, "sine", 0.05, 0);
    this.tone(1480, 0.12, "sine", 0.04, 0.07);
  }

  playChestRumble() {
    this.tone(150, 0.08, "triangle", 0.05);
  }

  playWin() {
    this.tone(523.25, 0.11, "triangle", 0.07, 0);
    this.tone(659.25, 0.11, "triangle", 0.07, 0.09);
    this.tone(783.99, 0.14, "triangle", 0.08, 0.18);
    this.tone(1046.5, 0.28, "sine", 0.08, 0.28);
  }

  playLose() {
    this.tone(330, 0.14, "triangle", 0.05, 0);
    this.tone(262, 0.22, "triangle", 0.05, 0.12);
  }

  playOrderStep() {
    this.tone(587.33, 0.09, "sine", 0.05, 0);
    this.tone(880, 0.14, "sine", 0.05, 0.08);
  }

  playSuccess() {
    this.tone(587.33, 0.1, "sine", 0.06, 0);
    this.tone(739.99, 0.1, "sine", 0.06, 0.08);
    this.tone(880, 0.12, "sine", 0.07, 0.16);
    this.tone(1174.66, 0.3, "triangle", 0.07, 0.25);
  }
}

export const sound = new SoundEngine();
