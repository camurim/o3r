import { GAME_CONFIG, PHYSICS, PLAYER_Z } from '../config/constants.js';
import { SPRITE_BASE_SCALE } from '../config/sprites.js';
import { accelerate, clamp, overlap, wrap } from '../engine/math.js';

const PLAYER_COLLISION_WIDTH = 80 * SPRITE_BASE_SCALE;

const TAUNT_DURATION_SECONDS = 1.5;
const INITIAL_TIME_SECONDS = 45.0;
const LAP_BONUS_SECONDS = 15;
const TOTAL_RACERS = 12;

const STEER_RAMP_RATE = 3.2; // ~0.1s tap -> mid, ~0.22s hold -> hard
const STEER_RETURN_RATE = 5.5;
const MID_TILT_THRESHOLD = 0.15;
const HARD_TILT_THRESHOLD = 0.62;

// Faixas de velocidade (0..1) para cada marcha automática (1 a 5)
const GEAR_THRESHOLDS = [
  { gear: 1, min: 0.0, max: 0.22 },
  { gear: 2, min: 0.22, max: 0.44 },
  { gear: 3, min: 0.44, max: 0.66 },
  { gear: 4, min: 0.66, max: 0.85 },
  { gear: 5, min: 0.85, max: 1.0 },
];

export const DICK_BIGODISTA_QUOTES = Object.freeze([
  'Sai da frente, estagiário!',
  'Meu Uno com escada nem precisa de nitro!',
  'Essa reunião podia ter sido um e-mail!',
  'Tô de home office... a 240 km/h!',
  'Com escada no teto é +50cv, chefia!',
  'Bota no mute que eu tô passando!',
  'O ponto bateu e eu já tô na pista!',
]);

/**
 * Player vehicle state, arcade driving physics, 5-level tilt state,
 * 4th-wall taunt timer (_lf_ / _lb_), OutRun countdown/checkpoints,
 * 5-speed gearbox, score, and race position.
 */
export class Player {
  constructor() {
    this._lastQuoteIndex = -1;
    this.bestLapTime = this._loadBestLap();
    this.reset();
  }

  reset() {
    this.position = 0; // Camera Z along track
    this.x = 0; // Lateral offset (-1..1 is on-road)
    this.speed = 0;
    this.steer = 0; // Continuous steering intensity (-1..1)
    this.tiltAngle = 0; // Combined steer + curve tilt (-1..1)
    this.turnState = 'straight'; // straight | midleft | hardleft | midright | hardright
    this.tauntTimer = 0; // > 0 means Dick Bigodista is looking back (_lb_)
    this.tauntQuote = '';
    this.isBraking = false;
    this.isOffRoad = false;
    this.crashTimer = 0;

    // Parallax horizontal scroll offsets (0..1)
    this.skyOffset = 0;
    this.mountainOffset = 0;
    this.cityOffset = 0;

    // Gearbox
    this.gear = 'N';
    this.gearRpm = 0;

    // OutRun Countdown & Checkpoints
    this.raceStarted = false;
    this.timeRemaining = INITIAL_TIME_SECONDS;
    this.isTimeOver = false;
    this.checkpointFlashTimer = 0;
    this.lastCheckpointBonus = 0;
    this._lastLowTimeSecond = 10;

    // Score, Distance & Position
    this.score = 0;
    this.totalDistance = 0;
    this.totalRacers = TOTAL_RACERS;
    this.racePosition = TOTAL_RACERS;

    // Lap tracking
    this.lap = 1;
    this.currentLapTime = 0;
    this.lastLapTime = null;
  }

  get speedPercent() {
    return this.speed / PHYSICS.MAX_SPEED;
  }

  get speedKmh() {
    return Math.round(this.speedPercent * PHYSICS.MAX_DISPLAY_KMH);
  }

  get viewMode() {
    return this.tauntTimer > 0 ? 'lb' : 'lf';
  }

  get isTaunting() {
    return this.tauntTimer > 0;
  }

  triggerTaunt(duration = TAUNT_DURATION_SECONDS, sound = null) {
    this.tauntTimer = duration;
    this.tauntQuote = this._pickNextQuote();
    if (!this.isTimeOver && this.raceStarted) {
      this.score += 150;
    }
    if (sound) sound.playTaunt();
  }

  update(dt, input, track, sound = null) {
    if (input.restartTriggered) {
      this.reset();
      if (sound) sound.playClick();
      return;
    }

    const playerSegment = track.findSegment(this.position + PLAYER_Z);
    const speedPercent = this.speedPercent;
    const dx = dt * PHYSICS.STEER_SPEED * speedPercent;
    const startPosition = this.position;

    // 4th-wall taunt timer (_lb_ for 1.5s when Q or Space is pressed)
    if (input.tauntTriggered) {
      this.triggerTaunt(TAUNT_DURATION_SECONDS, sound);
    } else if (this.tauntTimer > 0) {
      this.tauntTimer = Math.max(0, this.tauntTimer - dt);
    }

    if (this.checkpointFlashTimer > 0) {
      this.checkpointFlashTimer = Math.max(0, this.checkpointFlashTimer - dt);
    }

    if (this.crashTimer > 0) {
      this.crashTimer = Math.max(0, this.crashTimer - dt);
    }

    // Inicia o cronômetro assim que o jogador acelera pela primeira vez
    if (!this.raceStarted && input.accelerate && !this.isTimeOver) {
      this.raceStarted = true;
    }

    // Countdown estilo OutRun
    if (this.raceStarted && !this.isTimeOver) {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);

      // Beep de alerta nos últimos 5 segundos
      const ceilSec = Math.ceil(this.timeRemaining);
      if (ceilSec <= 5 && ceilSec > 0 && ceilSec < this._lastLowTimeSecond) {
        this._lastLowTimeSecond = ceilSec;
        if (sound) sound.playLowTimeBeep();
      }

      if (this.timeRemaining <= 0) {
        this.isTimeOver = true;
        if (sound) sound.playTimeOver();
      }
    }

    // Advance along track
    const stepDistance = dt * this.speed;
    this.position = wrap(this.position, stepDistance, track.trackLength);
    this.totalDistance += stepDistance;

    // Steering input + progressive 5-level tilt response
    if (!this.isTimeOver && input.left && !input.right) {
      this.x -= dx;
      this.steer = clamp(this.steer - STEER_RAMP_RATE * dt, -1, 1);
    } else if (!this.isTimeOver && input.right && !input.left) {
      this.x += dx;
      this.steer = clamp(this.steer + STEER_RAMP_RATE * dt, -1, 1);
    } else {
      if (Math.abs(this.steer) <= STEER_RETURN_RATE * dt) {
        this.steer = 0;
      } else {
        this.steer -= Math.sign(this.steer) * STEER_RETURN_RATE * dt;
      }
    }

    // Blend steering input with road curve intensity for natural 5-state banking
    const curveBias = clamp(playerSegment.curve * 0.055 * speedPercent, -0.32, 0.32);
    this.tiltAngle = clamp(this.steer + curveBias, -1, 1);
    this.turnState = this._resolveTurnState(this.tiltAngle);

    // Centrifugal force pushes the car toward the outside of curves
    this.x -= dx * speedPercent * playerSegment.curve * PHYSICS.CENTRIFUGAL;

    // Acceleration / braking / coasting (desacelera até parar em Time Over)
    this.isBraking = Boolean(!this.isTimeOver && input.brake && this.speed > 50);
    if (this.isTimeOver) {
      this.speed = accelerate(this.speed, PHYSICS.OFF_ROAD_DECEL, dt);
    } else if (input.accelerate) {
      this.speed = accelerate(this.speed, PHYSICS.ACCEL, dt);
    } else if (input.brake) {
      this.speed = accelerate(this.speed, PHYSICS.BREAKING, dt);
    } else {
      this.speed = accelerate(this.speed, PHYSICS.DECEL, dt);
    }

    // Off-road drag + colisão com placas, árvores e obstáculos de acostamento
    this.isOffRoad = this.x < -1 || this.x > 1;
    if (this.isOffRoad) {
      if (this.speed > PHYSICS.OFF_ROAD_LIMIT) {
        this.speed = accelerate(this.speed, PHYSICS.OFF_ROAD_DECEL, dt);
      }

      for (let i = 0; i < playerSegment.sprites.length; i++) {
        const sprite = playerSegment.sprites[i];
        if (!sprite.source.collidable) continue;

        const spriteW = sprite.source.w * SPRITE_BASE_SCALE;
        const spriteCenter = sprite.offset + (spriteW / 2) * (sprite.offset > 0 ? 1 : -1);
        if (overlap(this.x, PLAYER_COLLISION_WIDTH, spriteCenter, spriteW, 0.85)) {
          this.speed = PHYSICS.MAX_SPEED / 5;
          this.position = wrap(playerSegment.p1.world.z, -PLAYER_Z, track.trackLength);
          this._triggerCrash(sound);
          break;
        }
      }
    }

    // Colisão com carros rivais na pista (inspirado em road_racing/index.html)
    for (let i = 0; i < playerSegment.cars.length; i++) {
      const car = playerSegment.cars[i];
      const carW = car.sprite.w * SPRITE_BASE_SCALE;
      if (this.speed > car.speed) {
        if (overlap(this.x, PLAYER_COLLISION_WIDTH, car.offset, carW, 0.8)) {
          this.speed = car.speed * (car.speed / this.speed);
          this.position = wrap(car.z, -PLAYER_Z, track.trackLength);
          this._triggerCrash(sound);
          break;
        }
      }
    }

    // Clamp bounds
    this.x = clamp(this.x, -PHYSICS.MAX_LATERAL_X, PHYSICS.MAX_LATERAL_X);
    this.speed = clamp(this.speed, 0, PHYSICS.MAX_SPEED);

    // Atualiza marcha (N / 1-5) e RPM dinâmico por marcha
    this._updateGearbox();

    // Atualiza pontuação e posição estimada na corrida
    if (this.raceStarted && !this.isTimeOver && this.speed > 0) {
      this.score += Math.round(stepDistance * 0.045 * (1 + speedPercent));
      const progressRatio = clamp(this.totalDistance / (track.trackLength * 1.15), 0, 1);
      this.racePosition = Math.max(1, Math.round(TOTAL_RACERS - progressRatio * (TOTAL_RACERS - 1)));
    }

    // Update parallax layer offsets based on curve and distance traveled
    let deltaZ = this.position - startPosition;
    if (deltaZ < -track.trackLength / 2) {
      deltaZ += track.trackLength;
    }
    const curveDelta = (playerSegment.curve * deltaZ) / track.segmentLength;

    this.skyOffset = wrap(this.skyOffset, GAME_CONFIG.PARALLAX.SKY_SPEED * curveDelta, 1);
    this.mountainOffset = wrap(this.mountainOffset, GAME_CONFIG.PARALLAX.MOUNTAIN_SPEED * curveDelta, 1);
    this.cityOffset = wrap(this.cityOffset, GAME_CONFIG.PARALLAX.CITY_SPEED * curveDelta, 1);

    // Verifica cruzamento de Checkpoints estilo OutRun
    if (!this.isTimeOver && track.checkpoints?.length) {
      const prevPlayerZ = wrap(startPosition, PLAYER_Z, track.trackLength);
      const currPlayerZ = wrap(this.position, PLAYER_Z, track.trackLength);
      for (const cp of track.checkpoints) {
        if (this._crossedZ(prevPlayerZ, currPlayerZ, cp.z, track.trackLength)) {
          this._grantCheckpoint(cp.bonusSeconds, 1000, sound);
        }
      }
    }

    // Lap timer + bônus de tempo ao completar volta
    if (this.position > PLAYER_Z) {
      if (this.currentLapTime > 0 && startPosition < PLAYER_Z) {
        this.lastLapTime = this.currentLapTime;
        this.currentLapTime = 0;
        this.lap += 1;

        if (!this.isTimeOver) {
          this._grantCheckpoint(LAP_BONUS_SECONDS, 2500, sound);
        }

        if (this.bestLapTime === null || this.lastLapTime < this.bestLapTime) {
          this.bestLapTime = this.lastLapTime;
          this._saveBestLap(this.bestLapTime);
        }
      } else if (this.speed > 0 || this.currentLapTime > 0) {
        this.currentLapTime += dt;
      }
    }
  }

  _triggerCrash(sound) {
    if (this.crashTimer <= 0.15 && sound) {
      sound.playCollision();
    }
    this.crashTimer = 0.45;
  }

  _grantCheckpoint(bonusSeconds, bonusScore, sound) {
    this.timeRemaining = Math.min(99.9, this.timeRemaining + bonusSeconds);
    this.score += bonusScore;
    this.lastCheckpointBonus = bonusSeconds;
    this.checkpointFlashTimer = 2.0;
    this._lastLowTimeSecond = 10;
    if (sound) sound.playCheckpoint();
  }

  _crossedZ(prevZ, currZ, targetZ, trackLength) {
    if (prevZ <= currZ) {
      return prevZ < targetZ && currZ >= targetZ;
    }
    // Wraparound across finish line
    return (prevZ < targetZ && targetZ < trackLength) || (targetZ >= 0 && currZ >= targetZ);
  }

  _updateGearbox() {
    const pct = this.speedPercent;
    if (pct < 0.01) {
      this.gear = 'N';
      this.gearRpm = 0;
      return;
    }

    for (const band of GEAR_THRESHOLDS) {
      if (pct <= band.max || band.gear === 5) {
        this.gear = band.gear;
        const normalized = clamp((pct - band.min) / (band.max - band.min), 0, 1);
        // Mantém rotação realista entre 28% e 100% dentro da marcha ativa
        this.gearRpm = band.gear === 1 ? normalized : 0.28 + normalized * 0.72;
        return;
      }
    }
  }

  _resolveTurnState(tilt) {
    if (tilt <= -HARD_TILT_THRESHOLD) return 'hardleft';
    if (tilt <= -MID_TILT_THRESHOLD) return 'midleft';
    if (tilt >= HARD_TILT_THRESHOLD) return 'hardright';
    if (tilt >= MID_TILT_THRESHOLD) return 'midright';
    return 'straight';
  }

  _pickNextQuote() {
    let idx = Math.floor(Math.random() * DICK_BIGODISTA_QUOTES.length);
    if (idx === this._lastQuoteIndex && DICK_BIGODISTA_QUOTES.length > 1) {
      idx = (idx + 1) % DICK_BIGODISTA_QUOTES.length;
    }
    this._lastQuoteIndex = idx;
    return DICK_BIGODISTA_QUOTES[idx];
  }

  _loadBestLap() {
    try {
      const saved = localStorage.getItem('o3r_best_lap');
      return saved ? parseFloat(saved) : null;
    } catch {
      return null;
    }
  }

  _saveBestLap(time) {
    try {
      localStorage.setItem('o3r_best_lap', time.toFixed(3));
    } catch {
      // Ignore storage quota / private mode errors
    }
  }
}
