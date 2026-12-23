/**
 * Fixed-timestep game loop using requestAnimationFrame and performance.now().
 * Protects against background-tab delta spikes via dt clamping.
 */
export class GameLoop {
  /**
   * @param {object} options
   * @param {number} options.step - Fixed simulation timestep in seconds (e.g. 1/60)
   * @param {(dt: number) => void} options.update - Fixed-step simulation callback
   * @param {(alpha: number, fps: number) => void} options.render - Render callback
   */
  constructor({ step, update, render }) {
    this.step = step;
    this.update = update;
    this.render = render;

    this.running = false;
    this.rafId = null;
    this.lastTime = 0;
    this.accumulator = 0;

    // FPS tracking
    this.fps = 60;
    this._frameCount = 0;
    this._fpsTimer = 0;

    this._tick = this._tick.bind(this);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.accumulator = 0;
    this._frameCount = 0;
    this._fpsTimer = this.lastTime;
    this.rafId = requestAnimationFrame(this._tick);
  }

  stop() {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  _tick(now) {
    if (!this.running) return;

    // Clamp dt to 100ms max to prevent spiral of death on tab switch
    const dt = Math.min(0.1, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.accumulator += dt;

    while (this.accumulator >= this.step) {
      this.update(this.step);
      this.accumulator -= this.step;
    }

    // Update FPS estimate every 250ms
    this._frameCount += 1;
    if (now - this._fpsTimer >= 250) {
      this.fps = Math.round((this._frameCount * 1000) / (now - this._fpsTimer));
      this._frameCount = 0;
      this._fpsTimer = now;
    }

    const alpha = this.accumulator / this.step;
    this.render(alpha, this.fps);

    this.rafId = requestAnimationFrame(this._tick);
  }
}
