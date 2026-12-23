/**
 * SoundManager — Efeitos sonoros retrô procedurais via Web Audio API.
 * Não depende de arquivos externos e respeita preferência de mute em localStorage.
 */
const STORAGE_KEY = 'o3r_muted';

export class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = this._loadMuted();
  }

  toggleMute() {
    this.muted = !this.muted;
    this._saveMuted(this.muted);
    if (!this.muted) {
      this._ensureContext();
      this.playClick();
    }
    return this.muted;
  }

  playCheckpoint() {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6 arpeggio
    notes.forEach((freq, i) => {
      this._tone(ctx, freq, now + i * 0.065, 0.12, 'square', 0.08);
    });
  }

  playTaunt() {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Efeito cômico estilo buzina/risada arcade
    this._tone(ctx, 440, now, 0.07, 'sawtooth', 0.07);
    this._tone(ctx, 587.33, now + 0.08, 0.07, 'sawtooth', 0.07);
    this._tone(ctx, 493.88, now + 0.16, 0.11, 'sawtooth', 0.07);
  }

  playLowTimeBeep() {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    this._tone(ctx, 880, ctx.currentTime, 0.08, 'square', 0.06);
  }

  playTimeOver() {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    [392, 349.23, 311.13, 261.63].forEach((freq, i) => {
      this._tone(ctx, freq, now + i * 0.12, 0.18, 'sawtooth', 0.08);
    });
  }

  playClick() {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    this._tone(ctx, 660, ctx.currentTime, 0.05, 'triangle', 0.07);
  }

  playCountdownBeep(isGo = false) {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    if (isGo) {
      this._tone(ctx, 880, now, 0.14, 'square', 0.09);
      this._tone(ctx, 1318.5, now + 0.07, 0.28, 'square', 0.1);
    } else {
      this._tone(ctx, 440, now, 0.16, 'square', 0.08);
    }
  }

  playCollision() {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    this._tone(ctx, 145, now, 0.14, 'sawtooth', 0.12);
    this._tone(ctx, 88, now + 0.05, 0.18, 'square', 0.1);
  }

  playFuelPickup() {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    this._tone(ctx, 587.33, now, 0.07, 'triangle', 0.09);
    this._tone(ctx, 880, now + 0.06, 0.08, 'triangle', 0.09);
    this._tone(ctx, 1174.66, now + 0.12, 0.12, 'square', 0.07);
  }

  playFuelEmpty() {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    this._tone(ctx, 260, now, 0.11, 'sawtooth', 0.08);
    this._tone(ctx, 195, now + 0.11, 0.14, 'sawtooth', 0.08);
    this._tone(ctx, 140, now + 0.24, 0.18, 'triangle', 0.08);
  }

  playNitroStart() {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(740, now + 0.26);

    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);

    this._tone(ctx, 987.77, now + 0.06, 0.12, 'triangle', 0.06);
  }

  _ensureContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _tone(ctx, frequency, startTime, duration, type, volume) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, startTime);

    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration);
  }

  _loadMuted() {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  }

  _saveMuted(value) {
    try {
      localStorage.setItem(STORAGE_KEY, String(value));
    } catch {
      // Ignore storage errors
    }
  }
}
