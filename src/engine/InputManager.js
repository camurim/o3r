import { IS_DEBUG_BUILD } from '../config/constants.js';

/**
 * Keyboard input manager supporting Arrow keys and WASD.
 * Prevents page scrolling on navigation keys and resets state on window blur.
 */
const BASE_KEY_MAP = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'accelerate',
  KeyW: 'accelerate',
  ArrowDown: 'brake',
  KeyS: 'brake',
  Space: 'taunt',
  KeyQ: 'taunt',
  ShiftLeft: 'nitro',
  ShiftRight: 'nitro',
  KeyN: 'nitro',
  KeyR: 'restart',
  KeyP: 'pause',
  Escape: 'pause',
};

const DEBUG_KEY_MAP = {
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
};

const KEY_MAP = Object.freeze(
  IS_DEBUG_BUILD ? { ...BASE_KEY_MAP, ...DEBUG_KEY_MAP } : BASE_KEY_MAP,
);

const PREVENT_DEFAULT_CODES = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
]);

export class InputManager {
  constructor() {
    this.pressed = new Set();
    this.justPressed = new Set();
    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onBlur = this._onBlur.bind(this);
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
    this.justPressed.clear();
  }

  clearJustPressed() {
    this.justPressed.clear();
  }

  /**
   * Consome ações disparadas uma única vez (edge-trigger), como a provocação (olhar para trás).
   */
  consumeJustPressed(action) {
    if (this.justPressed.has(action)) {
      this.justPressed.delete(action);
      return true;
    }
    return false;
  }

  get state() {
    let faceDebugSlot = null;
    if (IS_DEBUG_BUILD) {
      for (let i = 1; i <= 6; i++) {
        if (this.consumeJustPressed(`face${i}`)) {
          faceDebugSlot = i;
        }
      }
    }

    return {
      left: this._isActionPressed('left'),
      right: this._isActionPressed('right'),
      accelerate: this._isActionPressed('accelerate'),
      brake: this._isActionPressed('brake'),
      nitro: this._isActionPressed('nitro'),
      tauntTriggered: this.consumeJustPressed('taunt'),
      restartTriggered: this.consumeJustPressed('restart'),
      pauseTriggered: this.consumeJustPressed('pause'),
      nextCharacterTriggered: IS_DEBUG_BUILD ? this.consumeJustPressed('nextCharacter') : false,
      faceDebugSlot,
    };
  }

  _isActionPressed(action) {
    for (const code of this.pressed) {
      if (KEY_MAP[code] === action) return true;
    }
    return false;
  }

  _onKeyDown(event) {
    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      return;
    }
    if (PREVENT_DEFAULT_CODES.has(event.code)) {
      event.preventDefault();
    }
    const action = KEY_MAP[event.code];
    if (action) {
      if (!event.repeat && !this.pressed.has(event.code)) {
        this.justPressed.add(action);
      }
      this.pressed.add(event.code);
    }
  }

  _onKeyUp(event) {
    this.pressed.delete(event.code);
  }

  _onBlur() {
    this.pressed.clear();
    this.justPressed.clear();
  }
}
