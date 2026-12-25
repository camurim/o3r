/**
 * TouchController — Gerenciador modular multi-touch de controles virtuais para O3R.
 *
 * - Suporta modo 'auto' (detecta dispositivo touch), 'on' (força overlay no desktop
 *   para testes com mouse/touch) e 'off' (desativado).
 * - Usa Pointer Events com rastreamento por `pointerId`, permitindo dirigir (◀ / ▶),
 *   acelerar (ACEL), frear (FREIO), usar NITRO e provocar (😈) simultaneamente.
 * - O pad direcional esquerdo suporta deslize contínuo (slide-to-steer) entre ◀ e ▶
 *   sem precisar levantar o dedo.
 * - Só ativa e captura toques durante a corrida ativa (COUNTDOWN / RACING sem pausa),
 *   garantindo que nunca intercepte menus, carrosséis ou botões da HUD.
 */

export function detectTouchDevice() {
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches)
  );
}

const OVERRIDE_ORDER = ['auto', 'on', 'off'];

export class TouchController {
  constructor({ overlayEl, steerPadEl, onFirstInteraction, onModeChange } = {}) {
    this.overlayEl = overlayEl || document.getElementById('touch-controls-overlay');
    this.steerPadEl = steerPadEl || document.getElementById('touch-steer-pad');
    this.onFirstInteraction = onFirstInteraction || null;
    this.onModeChange = onModeChange || null;

    this.isNativeTouchDevice = detectTouchDevice();
    this.overrideMode = 'auto';
    this.active = false;

    // Rastreamento multi-touch por pointerId
    this._steerPointerId = null;
    this._steerDir = 0; // -1 = left, 0 = neutral, 1 = right
    this._actionPointers = new Map(); // pointerId -> actionName
    this._actionCounts = {
      accelerate: 0,
      brake: 0,
      nitro: 0,
      taunt: 0,
    };
    this._tauntQueued = false;

    this._buttons = {
      left: this.overlayEl?.querySelector('[data-touch-action="left"]') || null,
      right: this.overlayEl?.querySelector('[data-touch-action="right"]') || null,
      accelerate: this.overlayEl?.querySelector('[data-touch-action="accelerate"]') || null,
      brake: this.overlayEl?.querySelector('[data-touch-action="brake"]') || null,
      nitro: this.overlayEl?.querySelector('[data-touch-action="nitro"]') || null,
      taunt: this.overlayEl?.querySelector('[data-touch-action="taunt"]') || null,
    };

    this._onSteerPointerDown = this._onSteerPointerDown.bind(this);
    this._onSteerPointerMove = this._onSteerPointerMove.bind(this);
    this._onSteerPointerUp = this._onSteerPointerUp.bind(this);
    this._onActionPointerDown = this._onActionPointerDown.bind(this);
    this._onActionPointerUp = this._onActionPointerUp.bind(this);
    this._onWindowBlur = this._onWindowBlur.bind(this);
    this._onVisibilityChange = this._onVisibilityChange.bind(this);
    this._preventContextMenu = (event) => event.preventDefault();

    this._syncVisibility();
  }

  attach() {
    if (this.steerPadEl) {
      this.steerPadEl.addEventListener('pointerdown', this._onSteerPointerDown);
      this.steerPadEl.addEventListener('pointermove', this._onSteerPointerMove);
      this.steerPadEl.addEventListener('pointerup', this._onSteerPointerUp);
      this.steerPadEl.addEventListener('pointercancel', this._onSteerPointerUp);
      this.steerPadEl.addEventListener('lostpointercapture', this._onSteerPointerUp);
      this.steerPadEl.addEventListener('contextmenu', this._preventContextMenu);
    }

    for (const action of ['accelerate', 'brake', 'nitro', 'taunt']) {
      const btn = this._buttons[action];
      if (!btn) continue;
      btn.addEventListener('pointerdown', this._onActionPointerDown);
      btn.addEventListener('pointerup', this._onActionPointerUp);
      btn.addEventListener('pointercancel', this._onActionPointerUp);
      btn.addEventListener('lostpointercapture', this._onActionPointerUp);
      btn.addEventListener('contextmenu', this._preventContextMenu);
    }

    window.addEventListener('blur', this._onWindowBlur);
    document.addEventListener('visibilitychange', this._onVisibilityChange);
  }

  detach() {
    if (this.steerPadEl) {
      this.steerPadEl.removeEventListener('pointerdown', this._onSteerPointerDown);
      this.steerPadEl.removeEventListener('pointermove', this._onSteerPointerMove);
      this.steerPadEl.removeEventListener('pointerup', this._onSteerPointerUp);
      this.steerPadEl.removeEventListener('pointercancel', this._onSteerPointerUp);
      this.steerPadEl.removeEventListener('lostpointercapture', this._onSteerPointerUp);
      this.steerPadEl.removeEventListener('contextmenu', this._preventContextMenu);
    }

    for (const action of ['accelerate', 'brake', 'nitro', 'taunt']) {
      const btn = this._buttons[action];
      if (!btn) continue;
      btn.removeEventListener('pointerdown', this._onActionPointerDown);
      btn.removeEventListener('pointerup', this._onActionPointerUp);
      btn.removeEventListener('pointercancel', this._onActionPointerUp);
      btn.removeEventListener('lostpointercapture', this._onActionPointerUp);
      btn.removeEventListener('contextmenu', this._preventContextMenu);
    }

    window.removeEventListener('blur', this._onWindowBlur);
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
    this.reset();
  }

  isOverlayEnabled() {
    if (this.overrideMode === 'on') return true;
    if (this.overrideMode === 'off') return false;
    return this.isNativeTouchDevice;
  }

  isVisible() {
    return this.active && this.isOverlayEnabled();
  }

  setActive(active) {
    const next = Boolean(active);
    if (this.active === next) return;
    this.active = next;
    if (!next) {
      this.reset();
    }
    this._syncVisibility();
  }

  cycleOverrideMode() {
    const idx = OVERRIDE_ORDER.indexOf(this.overrideMode);
    this.overrideMode = OVERRIDE_ORDER[(idx + 1) % OVERRIDE_ORDER.length];
    if (!this.isVisible()) {
      this.reset();
    }
    this._syncVisibility();
    if (this.onModeChange) {
      this.onModeChange(this.overrideMode, this.isOverlayEnabled());
    }
    return this.overrideMode;
  }

  reset() {
    this._steerPointerId = null;
    this._steerDir = 0;
    this._actionPointers.clear();
    this._actionCounts.accelerate = 0;
    this._actionCounts.brake = 0;
    this._actionCounts.nitro = 0;
    this._actionCounts.taunt = 0;
    this._tauntQueued = false;
    this._syncPressedClasses();
  }

  /**
   * Retorna o estado atual do frame para o InputManager (P1).
   */
  consumeState() {
    if (!this.isVisible()) {
      this._tauntQueued = false;
      return {
        left: false,
        right: false,
        accelerate: false,
        brake: false,
        nitro: false,
        tauntTriggered: false,
      };
    }

    const tauntTriggered = this._tauntQueued;
    this._tauntQueued = false;

    return {
      left: this._steerDir < 0,
      right: this._steerDir > 0,
      accelerate: this._actionCounts.accelerate > 0,
      brake: this._actionCounts.brake > 0,
      nitro: this._actionCounts.nitro > 0,
      tauntTriggered,
    };
  }

  _syncVisibility() {
    if (!this.overlayEl) return;
    const visible = this.isVisible();
    this.overlayEl.hidden = !visible;
    this.overlayEl.classList.toggle('is-visible', visible);
    document.body.classList.toggle('has-touch-overlay', visible);
  }

  _syncPressedClasses() {
    this._buttons.left?.classList.toggle('is-pressed', this._steerDir < 0);
    this._buttons.right?.classList.toggle('is-pressed', this._steerDir > 0);
    this._buttons.accelerate?.classList.toggle('is-pressed', this._actionCounts.accelerate > 0);
    this._buttons.brake?.classList.toggle('is-pressed', this._actionCounts.brake > 0);
    this._buttons.nitro?.classList.toggle('is-pressed', this._actionCounts.nitro > 0);
    this._buttons.taunt?.classList.toggle('is-pressed', this._actionCounts.taunt > 0);
  }

  _resolveSteerDir(clientX) {
    if (!this.steerPadEl) return 0;
    const rect = this.steerPadEl.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    const rel = (clientX - rect.left) / rect.width;
    // Zona morta sutil de 8% bem no centro entre os dois botões
    if (rel < 0.46) return -1;
    if (rel > 0.54) return 1;
    return this._steerDir || (rel < 0.5 ? -1 : 1);
  }

  _onSteerPointerDown(event) {
    if (!this.isVisible()) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    event.preventDefault();
    event.stopPropagation();
    this.onFirstInteraction?.();

    this._steerPointerId = event.pointerId;
    this._steerDir = this._resolveSteerDir(event.clientX);
    try {
      this.steerPadEl?.setPointerCapture(event.pointerId);
    } catch {
      // Alguns navegadores ignoram capture em eventos sintéticos
    }
    this._syncPressedClasses();
  }

  _onSteerPointerMove(event) {
    if (event.pointerId !== this._steerPointerId || !this.isVisible()) return;
    event.preventDefault();
    this._steerDir = this._resolveSteerDir(event.clientX);
    this._syncPressedClasses();
  }

  _onSteerPointerUp(event) {
    if (event.pointerId !== this._steerPointerId) return;
    this._steerPointerId = null;
    this._steerDir = 0;
    this._syncPressedClasses();
  }

  _onActionPointerDown(event) {
    if (!this.isVisible()) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    const btn = event.currentTarget;
    const action = btn?.dataset?.touchAction;
    if (!action || !(action in this._actionCounts)) return;

    event.preventDefault();
    event.stopPropagation();
    this.onFirstInteraction?.();

    if (!this._actionPointers.has(event.pointerId)) {
      this._actionPointers.set(event.pointerId, action);
      this._actionCounts[action] += 1;
      if (action === 'taunt') {
        this._tauntQueued = true;
      }
    }

    try {
      btn.setPointerCapture(event.pointerId);
    } catch {
      // Ignora se pointer capture não estiver disponível
    }
    this._syncPressedClasses();
  }

  _onActionPointerUp(event) {
    const action = this._actionPointers.get(event.pointerId);
    if (!action) return;
    this._actionPointers.delete(event.pointerId);
    this._actionCounts[action] = Math.max(0, this._actionCounts[action] - 1);
    this._syncPressedClasses();
  }

  _onWindowBlur() {
    this.reset();
  }

  _onVisibilityChange() {
    if (document.hidden) {
      this.reset();
    }
  }
}
