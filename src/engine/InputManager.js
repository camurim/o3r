import { IS_DEBUG_BUILD } from '../config/constants.js';
import { getControlsForPlayer, MAX_LOCAL_PLAYERS } from '../config/multiplayer.js';

/**
 * Keyboard input manager supporting 1P (WASD + Arrows combined) and 2P Local
 * (independent P1 and P2 mappings via `event.code`, differentiating ShiftLeft vs ShiftRight).
 */
const GLOBAL_BASE_KEYS = Object.freeze({
  KeyR: 'restart',
  Escape: 'pause',
  KeyP: 'pause',
});

const GLOBAL_DEBUG_KEYS = Object.freeze({
  KeyC: 'nextCharacter',
  Digit1: 'face1',
  Numpad1: 'face1',
  Digit2: 'face2',
  Numpad2: 'face2',
  Digit3: 'face3',
  Numpad3: 'face3',
  Digit4: 'face4',
  Numpad4: 'face4',
  Digit5: 'face5',
  Numpad5: 'face5',
  Digit6: 'face6',
  Numpad6: 'face6',
});

const PREVENT_DEFAULT_CODES = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
]);

export class InputManager {
  constructor(playerCount = 1, gamepadManager = null, touchController = null) {
    this.playerCount = Math.max(1, Math.min(MAX_LOCAL_PLAYERS, playerCount));
    this.gamepadManager = gamepadManager;
    this.touchController = touchController;
    this.pressed = new Set();
    this.justPressedGlobal = new Set();
    this.justPressedByPlayer = Array.from({ length: MAX_LOCAL_PLAYERS }, () => new Set());
    this._playerKeyLookup = [];
    this._globalKeyLookup = {};

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onBlur = this._onBlur.bind(this);

    this._rebuildKeymaps();
  }

  /**
   * Alterna entre modo 1 Jogador (WASD + Setas para P1) e 2 Jogadores Locais
   * (P1 = WASD + ShiftLeft + Q | P2 = Setas + ShiftRight/Enter/M + L/P).
   *
   * @param {number} count - 1 ou 2
   */
  setPlayerCount(count) {
    const next = Math.max(1, Math.min(MAX_LOCAL_PLAYERS, count));
    if (this.playerCount === next) return;
    this.playerCount = next;
    this.clearJustPressed();
    this._rebuildKeymaps();
  }

  attach() {
    window.addEventListener('keydown', this._onKeyDown, { passive: false });
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
  }

  detach() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    this.pressed.clear();
    this.clearJustPressed();
  }

  clearJustPressed() {
    this.justPressedGlobal.clear();
    for (let i = 0; i < this.justPressedByPlayer.length; i++) {
      this.justPressedByPlayer[i].clear();
    }
  }

  /**
   * Consome ações globais (pause, restart, debug).
   */
  consumeJustPressed(action) {
    if (this.justPressedGlobal.has(action)) {
      this.justPressedGlobal.delete(action);
      return true;
    }
    return false;
  }

  /**
   * Consome ação disparada uma única vez para um jogador específico (ex: taunt).
   */
  consumePlayerJustPressed(playerIndex, action) {
    const set = this.justPressedByPlayer[playerIndex];
    if (set && set.has(action)) {
      set.delete(action);
      return true;
    }
    return false;
  }

  pollGamepads() {
    if (this.gamepadManager) {
      this.gamepadManager.poll();
    }
  }

  /**
   * Retorna o estado de input independente para o jogador `playerIndex` (0 = P1, 1 = P2),
   * combinando teclado e gamepad correspondente de forma transparente.
   *
   * @param {number} [playerIndex=0]
   */
  getPlayerInput(playerIndex = 0) {
    const controls = getControlsForPlayer(playerIndex, this.playerCount);
    const isPressed = (codes) => codes.some((code) => this.pressed.has(code));
    const pad = this.gamepadManager ? this.gamepadManager.getSlot(playerIndex) : null;
    const touch =
      playerIndex === 0 && this.touchController ? this.touchController.consumeState() : null;

    return {
      left: isPressed(controls.left) || Boolean(pad?.left) || Boolean(touch?.left),
      right: isPressed(controls.right) || Boolean(pad?.right) || Boolean(touch?.right),
      accelerate:
        isPressed(controls.accelerate) || Boolean(pad?.accelerate) || Boolean(touch?.accelerate),
      brake: isPressed(controls.brake) || Boolean(pad?.brake) || Boolean(touch?.brake),
      nitro: isPressed(controls.nitro) || Boolean(pad?.nitro) || Boolean(touch?.nitro),
      tauntTriggered:
        this.consumePlayerJustPressed(playerIndex, 'taunt') ||
        Boolean(pad?.tauntTriggered) ||
        Boolean(touch?.tauntTriggered),
    };
  }

  /**
   * Array de inputs independentes por jogador: [inputs[0]] em 1P ou [inputs[0], inputs[1]] em 2P.
   */
  get inputs() {
    const list = [];
    for (let i = 0; i < this.playerCount; i++) {
      list.push(this.getPlayerInput(i));
    }
    return list;
  }

  /**
   * Ações globais da partida (pausa, reinício e atalhos de debug).
   */
  get globalState() {
    let faceDebugSlot = null;
    if (IS_DEBUG_BUILD) {
      for (let i = 1; i <= 6; i++) {
        if (this.consumeJustPressed(`face${i}`)) {
          faceDebugSlot = i;
        }
      }
    }

    let padPause = false;
    let padRestart = false;
    if (this.gamepadManager) {
      for (let i = 0; i < this.playerCount; i++) {
        const pad = this.gamepadManager.getSlot(i);
        if (pad?.pauseTriggered) padPause = true;
        if (pad?.restartTriggered) padRestart = true;
      }
    }

    return {
      restartTriggered: this.consumeJustPressed('restart') || padRestart,
      pauseTriggered: this.consumeJustPressed('pause') || padPause,
      nextCharacterTriggered: IS_DEBUG_BUILD ? this.consumeJustPressed('nextCharacter') : false,
      faceDebugSlot,
    };
  }

  /**
   * Compatibilidade direta com o modo 1 Jogador: combina inputs[0] + ações globais.
   */
  get state() {
    return {
      ...this.getPlayerInput(0),
      ...this.globalState,
    };
  }

  _rebuildKeymaps() {
    this._playerKeyLookup = [];
    for (let i = 0; i < this.playerCount; i++) {
      const controls = getControlsForPlayer(i, this.playerCount);
      const map = {};
      for (const [action, codes] of Object.entries(controls)) {
        for (let c = 0; c < codes.length; c++) {
          map[codes[c]] = action;
        }
      }
      this._playerKeyLookup.push(map);
    }

    // KeyP e Escape permanecem como Pausa universal em 1P e 2P
    this._globalKeyLookup = IS_DEBUG_BUILD
      ? { ...GLOBAL_BASE_KEYS, ...GLOBAL_DEBUG_KEYS }
      : { ...GLOBAL_BASE_KEYS };
  }

  _onKeyDown(event) {
    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      return;
    }
    if (PREVENT_DEFAULT_CODES.has(event.code)) {
      event.preventDefault();
    }

    const isFreshPress = !event.repeat && !this.pressed.has(event.code);

    const globalAction = this._globalKeyLookup[event.code];
    if (globalAction && isFreshPress) {
      this.justPressedGlobal.add(globalAction);
    }

    for (let i = 0; i < this._playerKeyLookup.length; i++) {
      const playerAction = this._playerKeyLookup[i][event.code];
      if (playerAction && isFreshPress) {
        this.justPressedByPlayer[i].add(playerAction);
      }
    }

    this.pressed.add(event.code);
  }

  _onKeyUp(event) {
    this.pressed.delete(event.code);
  }

  _onBlur() {
    this.pressed.clear();
    this.clearJustPressed();
  }
}
