/**
 * Web Audio API synthesizer for tactile sound effects
 * Completely client-side, zero external audio asset files
 */

class SoundController {
  private ctx: AudioContext | null = null;
  public muted: boolean = false;

  private initCtx() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  public playTone(freqs: number[], duration = 0.16, type: OscillatorType = 'sine', gainVal = 0.05) {
    if (this.muted) return;
    try {
      this.initCtx();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      freqs.forEach((freq, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + idx * duration * 0.6);

        const startTime = now + idx * duration * 0.6;
        gain.gain.setValueAtTime(0, startTime);
        gain.gain.linearRampToValueAtTime(gainVal, startTime + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(startTime);
        osc.stop(startTime + duration + 0.02);
      });
    } catch {
      // Audio not supported or blocked by browser policy
    }
  }

  public tap() {
    this.playTone([1200], 0.04, 'sine', 0.02);
    this.haptic(6);
  }

  public success() {
    this.playTone([659.25, 880, 1318.5], 0.18, 'sine', 0.04);
    this.haptic(14);
  }

  public mint() {
    this.playTone([523.25, 659.25, 783.99, 1046.5], 0.16, 'sine', 0.04);
    this.haptic([10, 30, 20]);
  }

  public error() {
    this.playTone([220, 164.81], 0.32, 'sawtooth', 0.035);
    this.haptic([40, 60, 40]);
  }

  public warning() {
    this.playTone([523.25, 392], 0.22, 'triangle', 0.04);
    this.haptic(20);
  }

  public haptic(pattern: number | number[] = 10) {
    if (this.muted) return;
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore haptic failures
      }
    }
  }
}

export const sound = new SoundController();
