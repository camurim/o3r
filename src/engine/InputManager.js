/**
 * Keyboard input manager supporting Arrow keys and WASD.
 * Prevents page scrolling on navigation keys and resets state on window blur.
 */
const KEY_MAP = Object.freeze({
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
  KeyR: 'restart',
});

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
    return {
      left: this._isActionPressed('left'),
      right: this._isActionPressed('right'),
      accelerate: this._isActionPressed('accelerate'),
      brake: this._isActionPressed('brake'),
      tauntTriggered: this.consumeJustPressed('taunt'),
      restartTriggered: this.consumeJustPressed('restart'),
    };
  }

  _isActionPressed(action) {
    for (const code of this.pressed) {
      if (KEY_MAP[code] === action) return true;
    }
    return false;
  }

  _onKeyDown(event) {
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
