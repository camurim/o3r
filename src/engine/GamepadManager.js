import { MAX_LOCAL_PLAYERS } from '../config/multiplayer.js';

/**
 * GamepadManager — Módulo desacoplado de suporte a Joysticks/Gamepads via W3C Gamepad API.
 * Compatível com controles Xbox, PlayStation, Switch Pro, 8BitDo e USB genéricos
 * (Standard Gamepad mapping), suportando 1P e 2P locais (slots 0 e 1).
 *
 * Mapeamento de corrida por controle:
 * - Direção:       Analógico Esquerdo (eixo X) ou D-Pad ←/→ (botões 14/15)
 * - Acelerar:      RT/R2 (botão 7), A/Cross (botão 0) ou D-Pad ↑ (botão 12)
 * - Frear:         LT/L2 (botão 6), B/Circle (botão 1) ou D-Pad ↓ (botão 13)
 * - Nitro (Turbo): X/Square (botão 2), RB/R1 (botão 5) ou LB/L1 (botão 4)
 * - Provocar:      Y/Triangle (botão 3) [edge-trigger]
 * - Pausa:         Start/Options (botão 9) [edge-trigger]
 * - Reiniciar:     Select/Back (botão 8) [edge-trigger]
 */

const AXIS_DEADZONE = 0.28;
const TRIGGER_THRESHOLD = 0.18;
const MENU_AXIS_THRESHOLD = 0.55;

function createEmptyPadState() {
  return {
    connected: false,
    left: false,
    right: false,
    accelerate: false,
    brake: false,
    nitro: false,
    tauntTriggered: false,
    pauseTriggered: false,
    restartTriggered: false,
    // Ações edge-triggered para navegação de menus (tela SELECT)
    navLeft: false,
    navRight: false,
    navUp: false,
    navDown: false,
    navConfirm: false,
  };
}

export class GamepadManager {
  constructor({ onStatusChange } = {}) {
    this.onStatusChange = onStatusChange || null;
    this._prevButtons = Array.from({ length: MAX_LOCAL_PLAYERS }, () => ({}));
    this._snapshots = Array.from({ length: MAX_LOCAL_PLAYERS }, () => createEmptyPadState());
    this._lastConnectedCount = -1;

    this._onConnectionChange = this._onConnectionChange.bind(this);
  }

  attach() {
    if (typeof window === 'undefined') return;
    window.addEventListener('gamepadconnected', this._onConnectionChange);
    window.addEventListener('gamepaddisconnected', this._onConnectionChange);
    this._notifyStatusIfChanged();
  }

  detach() {
    if (typeof window === 'undefined') return;
    window.removeEventListener('gamepadconnected', this._onConnectionChange);
    window.removeEventListener('gamepaddisconnected', this._onConnectionChange);
  }

  /**
   * Retorna a lista ordenada de gamepads conectados.
   *
   * @returns {Gamepad[]}
   */
  getConnectedPads() {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return [];
    }
    const raw = navigator.getGamepads();
    const active = [];
    for (let i = 0; i < raw.length; i++) {
      if (raw[i] && raw[i].connected) {
        active.push(raw[i]);
      }
    }
    return active;
  }

  /**
   * Faz polling de todos os slots (0 = P1, 1 = P2) uma vez por tick do GameLoop.
   */
  poll() {
    const pads = this.getConnectedPads();
    this._notifyStatusIfChanged(pads.length);

    for (let slot = 0; slot < MAX_LOCAL_PLAYERS; slot++) {
      const pad = pads[slot] || null;
      this._snapshots[slot] = this._readPad(pad, slot);
    }
  }

  /**
   * Retorna o último snapshot lido para o slot (0 = P1, 1 = P2).
   */
  getSlot(slotIndex = 0) {
    return this._snapshots[slotIndex] || createEmptyPadState();
  }

  _readPad(pad, slot) {
    const state = createEmptyPadState();
    const prev = this._prevButtons[slot];

    if (!pad) {
      this._prevButtons[slot] = {};
      return state;
    }

    state.connected = true;

    const btn = (idx) => {
      const b = pad.buttons?.[idx];
      return Boolean(b && (b.pressed || b.value > TRIGGER_THRESHOLD));
    };

    const axisX = pad.axes?.[0] ?? 0;
    const axisY = pad.axes?.[1] ?? 0;

    // Direção e condução contínua
    const left = axisX < -AXIS_DEADZONE || btn(14);
    const right = axisX > AXIS_DEADZONE || btn(15);
    const up = axisY < -MENU_AXIS_THRESHOLD || btn(12);
    const down = axisY > MENU_AXIS_THRESHOLD || btn(13);

    const accelerate = btn(7) || btn(0) || btn(12); // RT/R2, A/Cross ou D-Pad ↑
    const brake = btn(6) || btn(1) || btn(13);      // LT/L2, B/Circle ou D-Pad ↓
    const nitro = btn(2) || btn(5) || btn(4);       // X/Square, RB/R1 ou LB/L1
    const tauntHeld = btn(3);                       // Y/Triangle
    const pauseHeld = btn(9);                       // Start/Options
    const restartHeld = btn(8);                     // Select/Back
    const confirmHeld = btn(0) || btn(9);           // A/Cross ou Start

    const navLeftHeld = axisX < -MENU_AXIS_THRESHOLD || btn(14);
    const navRightHeld = axisX > MENU_AXIS_THRESHOLD || btn(15);

    // Edge-triggers (disparam uma única vez ao pressionar)
    const edge = (key, held) => {
      const triggered = held && !prev[key];
      prev[key] = held;
      return triggered;
    };

    state.left = left;
    state.right = right;
    state.accelerate = accelerate;
    state.brake = brake;
    state.nitro = nitro;
    state.tauntTriggered = edge('taunt', tauntHeld);
    state.pauseTriggered = edge('pause', pauseHeld);
    state.restartTriggered = edge('restart', restartHeld);

    state.navLeft = edge('navLeft', navLeftHeld);
    state.navRight = edge('navRight', navRightHeld);
    state.navUp = edge('navUp', up);
    state.navDown = edge('navDown', down);
    state.navConfirm = edge('navConfirm', confirmHeld);

    return state;
  }

  _onConnectionChange() {
    this._notifyStatusIfChanged();
  }

  _notifyStatusIfChanged(explicitCount = null) {
    const count = explicitCount !== null ? explicitCount : this.getConnectedPads().length;
    if (count !== this._lastConnectedCount) {
      this._lastConnectedCount = count;
      if (this.onStatusChange) {
        this.onStatusChange(count);
      }
    }
  }
}
