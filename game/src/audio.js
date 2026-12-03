// audio.js — engine hum, countdown beeps and a finish fanfare, all plain
// WebAudio. Nothing starts before the first user gesture (browsers demand
// it), every call is guarded, and M mutes. No audio files are shipped.

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineGain = null;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.filter = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 900;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 60;
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'square';
      this.engineOsc2.frequency.value = 92;
      const g2 = this.ctx.createGain();
      g2.gain.value = 0.4;
      this.engineOsc.connect(this.filter);
      this.engineOsc2.connect(g2);
      g2.connect(this.filter);
      this.filter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
      this.engineOsc2.start();
    } catch (e) {
      this.ctx = null;
    }
  }

  setEngine(ratio, running) {
    if (!this.ctx || !this.engineGain) return;
    try {
      const t = this.ctx.currentTime;
      const freq = 58 + ratio * 175;
      this.engineOsc.frequency.setTargetAtTime(freq, t, 0.08);
      this.engineOsc2.frequency.setTargetAtTime(freq * 1.5 + 4, t, 0.08);
      this.filter.frequency.setTargetAtTime(500 + ratio * 1400, t, 0.1);
      this.engineGain.gain.setTargetAtTime(
        this.muted || !running ? 0 : 0.045 + ratio * 0.035, t, 0.1,
      );
    } catch (e) { /* sound is decoration, never fatal */ }
  }

  beep(freq, dur = 0.12, type = 'sine', vol = 0.22) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch (e) { /* ignore */ }
  }

  countTick(final) {
    this.beep(final ? 1318 : 880, final ? 0.35 : 0.12, 'square', 0.16);
  }

  fanfare() {
    if (!this.ctx || this.muted) return;
    [523, 659, 784, 1046].forEach((f, i) => {
      window.setTimeout(() => this.beep(f, 0.22, 'triangle', 0.2), i * 130);
    });
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(this.muted ? 0 : 0.05, this.ctx.currentTime, 0.05);
    }
    return this.muted;
  }
}
