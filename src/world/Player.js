import { DEFAULT_CHARACTER_ID, getCharacterById } from '../config/characters.js';
import { GAME_CONFIG, PHYSICS, PLAYER_Z } from '../config/constants.js';
import { SPRITE_BASE_SCALE } from '../config/sprites.js';
import { accelerate, clamp, overlap, wrap } from '../engine/math.js';

const PLAYER_COLLISION_WIDTH = 80 * SPRITE_BASE_SCALE;

const TAUNT_DURATION_SECONDS = 1.5;
const INITIAL_TIME_SECONDS = 45.0;
const LAP_BONUS_SECONDS = 15;
const TOTAL_RACERS = 12;
const TOTAL_LAPS = 2;

const STEER_RAMP_RATE = 3.2;
const STEER_RETURN_RATE = 5.5;
const TURN_TILT_THRESHOLD = 0.15;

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
  'Meu Uno EP nem precisa de nitro!',
  'Homi por amor de Deus!!',
  'Há controvérsias!',
  'Com escada no teto é +50cv, chefia!',
  'Não sei qual o assunto, mas eu discordo!',
  'Vocês almoçam cedo, né?',
]);

/**
 * Player vehicle state, arcade driving physics, 3-state turn logic (left/straight/right),
 * 4th-wall taunt timer (lookingBack), OutRun countdown/checkpoints,
 * 5-speed gearbox, score, and race position.
 */
export class Player {
  constructor(character = getCharacterById(DEFAULT_CHARACTER_ID)) {
    this._lastQuoteIndex = -1;
    this.bestLapTime = this._loadBestLap();
    this.setCharacter(character);
    this.reset();
  }

  setCharacter(character) {
    const resolved = character || getCharacterById(DEFAULT_CHARACTER_ID);
    this.characterId = resolved.id;
    this.quotes = resolved.quotes?.length ? resolved.quotes : DICK_BIGODISTA_QUOTES;
    this._lastQuoteIndex = -1;
  }

  reset() {
    this.position = 0; // Camera Z along track
    this.x = 0; // Lateral offset (-1..1 is on-road)
    this.speed = 0;
    this.steer = 0; // Continuous steering intensity (-1..1)
    this.tiltAngle = 0; // Combined steer + curve tilt (-1..1)
    this.turnState = 'straight'; // left | straight | right
    this.tauntTimer = 0; // > 0 means Dick Bigodista is looking back (4th-wall break)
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

    // OutRun Countdown, Checkpoints & Fim de Corrida
    this.raceStarted = false;
    this.timeRemaining = INITIAL_TIME_SECONDS;
    this.isTimeOver = false;
    this.raceResult = null; // null | 'WIN' | 'LOSE'
    this.checkpointFlashTimer = 0;
    this.lastCheckpointBonus = 0;
    this._lastLowTimeSecond = 10;

    // Score, Distance, Position & Eventos da Corrida
    this.score = 0;
    this.totalDistance = 0;
    this.totalRacers = TOTAL_RACERS;
    this.racePosition = TOTAL_RACERS;
    this._positionPenalty = 0;
    this._events = [];

    // Lap tracking
    this.lap = 1;
    this.totalLaps = TOTAL_LAPS;
    this.currentLapTime = 0;
    this.lastLapTime = null;
  }

  get speedPercent() {
    return this.speed / PHYSICS.MAX_SPEED;
  }

  get speedKmh() {
    return Math.round(this.speedPercent * PHYSICS.MAX_DISPLAY_KMH);
  }

  get isLookingBack() {
    return this.tauntTimer > 0;
  }

  get isTaunting() {
    return this.tauntTimer > 0;
  }

  get isRaceFinished() {
    return this.isTimeOver || this.raceResult !== null;
  }

  consumeEvents() {
    if (this._events.length === 0) return [];
    const batch = this._events;
    this._events = [];
    return batch;
  }

  _emitEvent(type, payload = {}) {
    this._events.push({ type, ...payload });
  }

  triggerTaunt(duration = TAUNT_DURATION_SECONDS, sound = null) {
    this.tauntTimer = duration;
    this.tauntQuote = this._pickNextQuote();
    if (!this.isTimeOver && this.raceStarted) {
      this.score += 150;
    }
    if (sound) sound.playTaunt();
  }

  /**
   * Atualiza o veículo em modo demonstração suave enquanto a tela 'SELECT' está aberta,
   * mantendo a pista e o parallax animados ao fundo sem iniciar o cronômetro nem colisões.
   */
  updateDemo(dt, track) {
    const startPosition = this.position;
    const demoSpeed = PHYSICS.MAX_SPEED * 0.28;
    const playerSegment = track.findSegment(this.position + PLAYER_Z);

    this.speed = demoSpeed;
    this.position = wrap(this.position, dt * demoSpeed, track.trackLength);
    this.x = Math.sin(this.position * 0.00018) * 0.25;
    this.tiltAngle = clamp(playerSegment.curve * 0.08, -0.5, 0.5);
    this.turnState = this._resolveTurnState(this.tiltAngle);
    this.isBraking = false;
    this.isOffRoad = false;

    let deltaZ = this.position - startPosition;
    if (deltaZ < -track.trackLength / 2) {
      deltaZ += track.trackLength;
    }
    const curveDelta = (playerSegment.curve * deltaZ) / track.segmentLength;
    this.skyOffset = wrap(this.skyOffset, GAME_CONFIG.PARALLAX.SKY_SPEED * curveDelta, 1);
    this.mountainOffset = wrap(this.mountainOffset, GAME_CONFIG.PARALLAX.MOUNTAIN_SPEED * curveDelta, 1);
    this.cityOffset = wrap(this.cityOffset, GAME_CONFIG.PARALLAX.CITY_SPEED * curveDelta, 1);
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

    // 4th-wall taunt timer (lookingBack for 1.5s when Q or Space is pressed)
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
    if (!this.raceStarted && input.accelerate && !this.isRaceFinished) {
      this.raceStarted = true;
    }

    // Countdown estilo OutRun
    if (this.raceStarted && !this.isRaceFinished) {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);

      // Beep de alerta nos últimos 5 segundos
      const ceilSec = Math.ceil(this.timeRemaining);
      if (ceilSec <= 5 && ceilSec > 0 && ceilSec < this._lastLowTimeSecond) {
        this._lastLowTimeSecond = ceilSec;
        if (sound) sound.playLowTimeBeep();
      }

      if (this.timeRemaining <= 0) {
        this.isTimeOver = true;
        this.raceResult = 'LOSE';
        this._emitEvent('LOSE', { reason: 'TIME_OVER', position: this.racePosition });
        if (sound) sound.playTimeOver();
      }
    }

    // Advance along track
    const stepDistance = dt * this.speed;
    this.position = wrap(this.position, stepDistance, track.trackLength);
    this.totalDistance += stepDistance;

    // Steering input + smooth tilt response
    if (!this.isRaceFinished && input.left && !input.right) {
      this.x -= dx;
      this.steer = clamp(this.steer - STEER_RAMP_RATE * dt, -1, 1);
    } else if (!this.isRaceFinished && input.right && !input.left) {
      this.x += dx;
      this.steer = clamp(this.steer + STEER_RAMP_RATE * dt, -1, 1);
    } else {
      if (Math.abs(this.steer) <= STEER_RETURN_RATE * dt) {
        this.steer = 0;
      } else {
        this.steer -= Math.sign(this.steer) * STEER_RETURN_RATE * dt;
      }
    }

    // Blend steering input with road curve intensity for 3-state turning (left | straight | right)
    const curveBias = clamp(playerSegment.curve * 0.055 * speedPercent, -0.32, 0.32);
    this.tiltAngle = clamp(this.steer + curveBias, -1, 1);
    this.turnState = this._resolveTurnState(this.tiltAngle);

    // Centrifugal force pushes the car toward the outside of curves
    this.x -= dx * speedPercent * playerSegment.curve * PHYSICS.CENTRIFUGAL;

    // Acceleration / braking / coasting (desacelera até parar no fim da corrida)
    this.isBraking = Boolean(!this.isRaceFinished && input.brake && this.speed > 50);
    if (this.isRaceFinished) {
      this.speed = accelerate(this.speed, PHYSICS.OFF_ROAD_DECEL, dt);
    } else if (input.accelerate) {
      this.speed = accelerate(this.speed, PHYSICS.ACCEL, dt);
    } else if (input.brake) {
      this.speed = accelerate(this.speed, PHYSICS.BREAKING, dt);
    } else {
      this.speed = accelerate(this.speed, PHYSICS.DECEL, dt);
    }

    // Off-road drag + colisão com placas, árvores e obstáculos de acostamento
    let collided = false;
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
          this._triggerCrash(sound, 'scenery');
          collided = true;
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
          this._triggerCrash(sound, 'rival');
          collided = true;
          break;
        }
      }
    }

    // Clamp bounds
    this.x = clamp(this.x, -PHYSICS.MAX_LATERAL_X, PHYSICS.MAX_LATERAL_X);
    this.speed = clamp(this.speed, 0, PHYSICS.MAX_SPEED);

    // Atualiza marcha (N / 1-5) e RPM dinâmico por marcha
    this._updateGearbox();

    const prevPlayerZ = wrap(startPosition, PLAYER_Z, track.trackLength);
    const currPlayerZ = wrap(this.position, PLAYER_Z, track.trackLength);

    // Detecção de ultrapassagens reais de rivais + atualização de posição e placar
    if (this.raceStarted && !this.isRaceFinished) {
      let overtookRival = false;
      let overtakenByRival = false;

      if (!collided && track.cars?.length) {
        for (let i = 0; i < track.cars.length; i++) {
          const car = track.cars[i];
          const prevCarZ = wrap(car.z, -dt * car.speed, track.trackLength);

          if (this.speed > car.speed && this._crossedZ(prevPlayerZ, currPlayerZ, car.z, track.trackLength)) {
            overtookRival = true;
            this.score += 250;
          } else if (car.speed > this.speed && this._crossedZ(prevCarZ, car.z, currPlayerZ, track.trackLength)) {
            overtakenByRival = true;
          }
        }
      }

      if (this.speed > 0) {
        this.score += Math.round(stepDistance * 0.045 * (1 + speedPercent));
      }

      if (overtookRival) {
        this._positionPenalty = Math.max(0, this._positionPenalty - 1);
      } else if (overtakenByRival) {
        this._positionPenalty = Math.min(3, this._positionPenalty + 1);
      }

      const prevRacePos = this.racePosition;
      const progressRatio = clamp(this.totalDistance / (track.trackLength * 0.94), 0, 1);
      const basePosition = Math.max(1, Math.round(TOTAL_RACERS - progressRatio * (TOTAL_RACERS - 1)));
      this.racePosition = clamp(basePosition + this._positionPenalty, 1, TOTAL_RACERS);

      if (this.racePosition < prevRacePos || overtookRival) {
        this._emitEvent('OVERTAKE', { position: this.racePosition });
      } else if (this.racePosition > prevRacePos || overtakenByRival) {
        this._emitEvent('OVERTAKEN', { position: this.racePosition });
      }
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
    if (!this.isRaceFinished && track.checkpoints?.length) {
      for (const cp of track.checkpoints) {
        if (this._crossedZ(prevPlayerZ, currPlayerZ, cp.z, track.trackLength)) {
          this._grantCheckpoint(cp.bonusSeconds, 1000, sound);
        }
      }
    }

    // Lap timer + condição de vitória / derrota ao cruzar a linha de chegada
    if (this.position > PLAYER_Z) {
      if (this.currentLapTime > 0 && startPosition < PLAYER_Z) {
        this.lastLapTime = this.currentLapTime;
        this.currentLapTime = 0;

        if (this.bestLapTime === null || this.lastLapTime < this.bestLapTime) {
          this.bestLapTime = this.lastLapTime;
          this._saveBestLap(this.bestLapTime);
        }

        if (!this.isRaceFinished) {
          if (this.racePosition === 1) {
            this.raceResult = 'WIN';
            this.score += 5000;
            this._emitEvent('WIN', { position: 1 });
            if (sound) sound.playCheckpoint();
          } else if (this.lap >= TOTAL_LAPS) {
            this.raceResult = 'LOSE';
            this._emitEvent('LOSE', { reason: 'POSITION', position: this.racePosition });
            if (sound) sound.playTimeOver();
          } else {
            this.lap += 1;
            this._grantCheckpoint(LAP_BONUS_SECONDS, 2500, sound);
          }
        }
      } else if (!this.isRaceFinished && (this.speed > 0 || this.currentLapTime > 0)) {
        this.currentLapTime += dt;
      }
    }
  }

  _triggerCrash(sound, target = 'rival') {
    if (this.crashTimer <= 0.15) {
      if (sound) sound.playCollision();
      this._emitEvent('COLLISION', { target });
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
    if (tilt <= -TURN_TILT_THRESHOLD) return 'left';
    if (tilt >= TURN_TILT_THRESHOLD) return 'right';
    return 'straight';
  }

  _pickNextQuote() {
    const pool = this.quotes?.length ? this.quotes : DICK_BIGODISTA_QUOTES;
    let idx = Math.floor(Math.random() * pool.length);
    if (idx === this._lastQuoteIndex && pool.length > 1) {
      idx = (idx + 1) % pool.length;
    }
    this._lastQuoteIndex = idx;
    return pool[idx];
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
