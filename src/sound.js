// Procedural Web Audio API chess & move-badge sound effects

class SoundManager {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  _ensureCtx() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _tone(freq, dur, type = 'sine', vol = 0.14, delay = 0, endFreq = null) {
    if (!this.enabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playMove() {
    this._tone(190, 0.06, 'triangle', 0.18, 0, 120);
  }

  playCapture() {
    this._tone(260, 0.08, 'sawtooth', 0.14, 0, 95);
    this._tone(140, 0.07, 'triangle', 0.18, 0.02, 70);
  }

  playCastle() {
    this._tone(200, 0.055, 'triangle', 0.16, 0, 130);
    this._tone(230, 0.065, 'triangle', 0.16, 0.08, 140);
  }

  playCheck() {
    this._tone(520, 0.1, 'triangle', 0.16, 0, 440);
    this._tone(660, 0.12, 'sine', 0.12, 0.05, 580);
  }

  playBrilliant() {
    this._tone(587.33, 0.12, 'sine', 0.13, 0.04);
    this._tone(880, 0.16, 'sine', 0.14, 0.12);
    this._tone(1174.66, 0.24, 'sine', 0.12, 0.2);
  }

  playBlunder() {
    this._tone(180, 0.16, 'sawtooth', 0.1, 0.05, 110);
    this._tone(125, 0.22, 'triangle', 0.12, 0.16, 85);
  }

  playGameOver() {
    this._tone(392, 0.15, 'triangle', 0.15, 0);
    this._tone(493.88, 0.15, 'triangle', 0.15, 0.12);
    this._tone(587.33, 0.3, 'triangle', 0.16, 0.24);
  }

  playMissileIncoming() {
    if (!this.enabled) return;
    this._tone(920, 0.58, 'sine', 0.11, 0, 210);
    this._tone(460, 0.58, 'triangle', 0.08, 0.02, 120);
  }

  playExplosion() {
    if (!this.enabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;

    // Deep sub-bass boom
    this._tone(120, 0.65, 'sawtooth', 0.24, 0, 26);
    this._tone(82, 0.85, 'triangle', 0.28, 0.02, 20);
    this._tone(175, 0.35, 'square', 0.12, 0, 38);

    // Filtered white-noise blast rumble
    try {
      const sampleRate = ctx.sampleRate || 44100;
      const length = Math.floor(sampleRate * 0.9);
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 1.5);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(650, ctx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(90, ctx.currentTime + 0.85);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.32, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.88);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(ctx.currentTime);
    } catch (e) {}
  }
}

export const sound = new SoundManager();
