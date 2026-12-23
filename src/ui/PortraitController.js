import { FACE_STATES } from '../config/sprites.js';

const PERMANENT_STATES = new Set([FACE_STATES.WIN, FACE_STATES.LOSE]);

const REACTION_DURATIONS = Object.freeze({
  [FACE_STATES.SELECT]: 0.32,
  [FACE_STATES.NEUTRAL]: 0.2,
  [FACE_STATES.ANGRY]: 0.44,
  [FACE_STATES.LAUGH]: 0.38,
  [FACE_STATES.WIN]: 0.5,
  [FACE_STATES.LOSE]: 0.55,
});

/**
 * PortraitController — Controla o retrato animado e reativo do piloto na HUD
 * no estilo clássico do "Doomguy", com idle bob contínuo e micro-animações
 * específicas por expressão (SELECT, NEUTRAL, ANGRY, LAUGH, WIN, LOSE).
 */
export class PortraitController {
  constructor({ canvas, container, stateLabel, nameLabel } = {}) {
    this.canvas = canvas || document.getElementById('hud-face-canvas');
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.container = container || document.getElementById('hud-portrait-panel');
    this.stateLabel = stateLabel || document.getElementById('hud-face-state');
    this.nameLabel = nameLabel || document.getElementById('hud-portrait-name');

    this.faceBundle = null;
    this.state = FACE_STATES.NEUTRAL;
    this._locked = false;
    this._elapsed = 0;
    this._autoResetTimer = 0;
    this._reactionTimer = 0;
    this._reactionDuration = 0.25;
    this._lastRenderTime = performance.now();

    this._syncDomState();
  }

  setCharacterName(name) {
    if (this.nameLabel && name) {
      this.nameLabel.textContent = name.toUpperCase();
    }
  }

  setFaceBundle(faceBundle) {
    this.faceBundle = faceBundle;
  }

  /**
   * Altera a expressão do retrato e dispara a micro-animação correspondente.
   * Retorna automaticamente para NEUTRAL após `durationMs`, exceto em WIN e LOSE.
   *
   * @param {keyof typeof FACE_STATES} state
   * @param {number} [durationMs=2000]
   * @param {object} [options]
   * @param {boolean} [options.force=false] - Permite sobrescrever estado travado (WIN/LOSE)
   */
  setFaceState(state, durationMs = 2000, { force = false } = {}) {
    if (this._locked && !force) return;

    const normalized = typeof state === 'string' ? state.toUpperCase() : FACE_STATES.NEUTRAL;
    const validState = FACE_STATES[normalized] || FACE_STATES.NEUTRAL;

    this.state = validState;
    this._locked = PERMANENT_STATES.has(validState) && !force;
    this._reactionDuration = REACTION_DURATIONS[validState] || 0.3;
    this._reactionTimer = this._reactionDuration;

    if (PERMANENT_STATES.has(validState) || !durationMs || durationMs <= 0 || validState === FACE_STATES.NEUTRAL) {
      this._autoResetTimer = 0;
    } else {
      this._autoResetTimer = durationMs / 1000;
    }

    this._syncDomState();
  }

  /**
   * Dispara um pulso visual discreto (borda/shake) na moldura da HUD em eventos da corrida.
   *
   * @param {'overtake' | 'danger' | 'win'} kind
   */
  pulseFrame(kind) {
    if (!this.container) return;
    const classes = ['is-pulse-overtake', 'is-pulse-danger', 'is-pulse-win'];
    this.container.classList.remove(...classes);
    // Força reflow para reiniciar a animação CSS caso ocorra em sequência rápida
    void this.container.offsetWidth;
    if (kind === 'overtake') this.container.classList.add('is-pulse-overtake');
    else if (kind === 'danger') this.container.classList.add('is-pulse-danger');
    else if (kind === 'win') this.container.classList.add('is-pulse-win');
  }

  reset() {
    this.state = FACE_STATES.NEUTRAL;
    this._locked = false;
    this._autoResetTimer = 0;
    this._reactionTimer = 0;
    if (this.container) {
      this.container.classList.remove('is-pulse-overtake', 'is-pulse-danger', 'is-pulse-win');
    }
    this._syncDomState();
  }

  update(speedPercent = 0) {
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0, (now - this._lastRenderTime) / 1000));
    this._lastRenderTime = now;

    this._elapsed += dt;

    if (this._autoResetTimer > 0) {
      this._autoResetTimer = Math.max(0, this._autoResetTimer - dt);
      if (this._autoResetTimer === 0 && !PERMANENT_STATES.has(this.state)) {
        this.state = FACE_STATES.NEUTRAL;
        this._syncDomState();
      }
    }

    if (this._reactionTimer > 0) {
      this._reactionTimer = Math.max(0, this._reactionTimer - dt);
    }

    this._render(speedPercent);
  }

  _syncDomState() {
    if (this.container) {
      this.container.dataset.faceState = this.state;
    }
    if (this.stateLabel) {
      this.stateLabel.textContent = this.state;
    }
  }

  _render(speedPercent) {
    const ctx = this.ctx;
    const canvas = this.canvas;
    if (!ctx || !canvas) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Fundo Twilight Purple com vinheta retrô
    const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.42, w * 0.1, w * 0.5, h * 0.5, w * 0.72);
    bgGrad.addColorStop(0, '#3D246B');
    bgGrad.addColorStop(1, '#1A0E33');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const frame = this.faceBundle ? this.faceBundle.getFrameRect(this.state) : null;
    if (!frame) return;

    const t = this._elapsed;
    const p = this._reactionDuration > 0 ? 1 - this._reactionTimer / this._reactionDuration : 1;

    // 1. Idle bob / respiração contínua estilo Doomguy
    const bobSpeed = this.state === FACE_STATES.LOSE ? 1.5 : 2.8 + speedPercent * 1.4;
    const bobAmp = this.state === FACE_STATES.LOSE ? 1.0 : 2.0;
    let offsetX = 0;
    let offsetY = Math.sin(t * bobSpeed) * bobAmp;
    let scale = 1 + Math.sin(t * bobSpeed) * 0.014;
    let rotation = Math.sin(t * (bobSpeed * 0.5)) * 0.012;

    // 2. Micro-animações de reação ao trocar estado
    if (this.state === FACE_STATES.ANGRY && p < 1) {
      const decay = 1 - p;
      offsetX += Math.sin(p * Math.PI * 10) * 6.5 * decay;
      offsetY += Math.cos(p * Math.PI * 8) * 2.0 * decay;
      rotation += Math.sin(p * Math.PI * 10) * 0.06 * decay;
      scale += 0.05 * decay;
    } else if (this.state === FACE_STATES.LAUGH && p < 1) {
      const pop = Math.sin(p * Math.PI);
      scale += pop * 0.14;
      offsetY -= pop * 5.0;
    } else if (this.state === FACE_STATES.WIN) {
      if (p < 1) {
        const pop = Math.sin(p * Math.PI);
        scale += pop * 0.18;
        offsetY -= pop * 6.5;
      }
      // Balanço animado contínuo durante comemoração
      offsetY += Math.abs(Math.sin(t * 5.2)) * -2.8;
      rotation += Math.sin(t * 5.2) * 0.035;
    } else if (this.state === FACE_STATES.LOSE) {
      // Leve caída e tombamento abatido
      const droop = Math.min(1, p * 1.6);
      offsetY += 6.5 * droop;
      rotation -= 0.055 * droop;
      scale -= 0.03 * droop;
    } else if (this.state === FACE_STATES.SELECT && p < 1) {
      const pop = Math.sin(p * Math.PI);
      scale += pop * 0.1;
    }

    ctx.save();
    ctx.translate(w * 0.5 + offsetX, h * 0.54 + offsetY);
    ctx.rotate(rotation);
    ctx.scale(scale, scale);

    if (this.state === FACE_STATES.LOSE) {
      ctx.filter = 'saturate(0.75) brightness(0.9)';
    }

    const drawSize = Math.round(Math.min(w, h) * 0.94);
    ctx.drawImage(
      frame.image,
      frame.sx,
      frame.sy,
      frame.sw,
      frame.sh,
      -drawSize * 0.5,
      -drawSize * 0.52,
      drawSize,
      drawSize,
    );

    ctx.restore();
  }
}
