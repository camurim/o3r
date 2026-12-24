import { DEFAULT_CHARACTER_ID, getCharacterById } from '../config/characters.js';
import { GAME_CONFIG, PHYSICS, PLAYER_Z } from '../config/constants.js';
import { SPRITE_BASE_SCALE } from '../config/sprites.js';
import { accelerate, clamp, overlap, wrap } from '../engine/math.js';

const PLAYER_COLLISION_WIDTH = 80 * SPRITE_BASE_SCALE;

const TAUNT_DURATION_SECONDS = 1.5;
const INITIAL_TIME_SECONDS = 45.0;
const LAP_BONUS_SECONDS = 15;
const TOTAL_RACERS = 10;
const TOTAL_LAPS = 2;

const MAX_FUEL = 100;
const DEFAULT_FUEL_CONSUMPTION_RATE = 4.2; // Unidades/s em velocidade máxima
const LOW_FUEL_THRESHOLD = 25;
const EMPTY_FUEL_SPEED_FACTOR = 0.3; // 30% da velocidade máxima com tanque vazio
const EMPTY_FUEL_ACCEL_FACTOR = 0.32; // Aceleração bem reduzida sem combustível
const DEFAULT_FUEL_PICKUP_AMOUNT = 35;

const MAX_NITRO = 100;
const NITRO_DRAIN_RATE = 24; // ~4.1s de turbo total (~1.4s por segmento)
const NITRO_SPEED_FACTOR = 1.38; // +38% acima da velocidade máxima normal
const NITRO_ACCEL_FACTOR = 2.45; // Aceleração forte instantânea
const NITRO_CHECKPOINT_BONUS = 34; // Recarrega ~1 segmento ao passar checkpoint com folga de tempo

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
  constructor(
    character = getCharacterById(DEFAULT_CHARACTER_ID),
    { playerIndex = 0, startZ = 0, startX = 0 } = {},
  ) {
    this.playerIndex = playerIndex;
    this.id = `p${playerIndex + 1}`;
    this.startZ = startZ;
    this.startX = startX;
    this._lastQuoteIndex = -1;
    this.bestLapTime = this._loadBestLap();
    this.setCharacter(character);
    this.reset();
  }

  setCharacter(character) {
    const resolved = character || getCharacterById(DEFAULT_CHARACTER_ID);
    this.characterId = resolved.id;
    this.characterName = resolved.name;
    this.quotes = resolved.quotes?.length ? resolved.quotes : DICK_BIGODISTA_QUOTES;
    this._lastQuoteIndex = -1;
  }

  reset(trackConfig = null, { startZ = this.startZ, startX = this.startX } = {}) {
    this.startZ = startZ;
    this.startX = startX;
    this.position = startZ; // Camera Z along track
    this.x = startX; // Lateral offset (-1..1 is on-road)
    this.speed = 0;
    this.maxSpeed = PHYSICS.MAX_SPEED;
    this.accel = PHYSICS.ACCEL;
    this.steer = 0; // Continuous steering intensity (-1..1)
    this.tiltAngle = 0; // Combined steer + curve tilt (-1..1)
    this.turnState = 'straight'; // left | straight | right
    this.tauntTimer = 0; // > 0 means pilot is looking back (4th-wall break)
    this.tauntQuote = '';
    this.isBraking = false;
    this.isOffRoad = false;
    this.crashTimer = 0;

    // Estado visual / HUD individual por jogador (pronto para HUDs independentes em 2P)
    this.faceState = 'NEUTRAL';
    this.faceTimer = 0;
    this.reactionState = null;
    this.hudFlash = null;
    this._pvpCooldown = 0;

    // Parallax horizontal scroll offsets (0..1)
    this.skyOffset = 0;
    this.mountainOffset = 0;
    this.cityOffset = 0;

    // Gearbox & Revving em ponto morto no grid
    this.gear = 'N';
    this.gearRpm = 0;
    this.revLevel = 0;

    // Combustível (0 a 100, reinicia cheio em toda corrida/etapa)
    this.maxFuel = MAX_FUEL;
    this.fuel = MAX_FUEL;
    this.fuelConsumptionRate = DEFAULT_FUEL_CONSUMPTION_RATE;
    this.fuelPickupFlashTimer = 0;
    this.fuelPickupBurst = 0;
    this._lowFuelWarned = false;
    this._emptyFuelWarned = false;

    // Nitro / Turbo (0 a 100% dividido em 3 segmentos, reinicia cheio em cada corrida)
    this.maxNitro = MAX_NITRO;
    this.nitro = MAX_NITRO;
    this.nitroActive = false;
    this.nitroBlend = 0; // 0..1 para suavizar zoom de FOV e linhas de velocidade
    this._nitroSfxCooldown = 0;

    if (trackConfig?.resetPickups) {
      trackConfig.resetPickups();
    }

    // OutRun Countdown, Checkpoints & Fim de Corrida
    this.raceStarted = false;
    this.timeRemaining = trackConfig?.initialTime || INITIAL_TIME_SECONDS;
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

    // Lap & Total Race tracking
    this.lap = 1;
    this.totalLaps = trackConfig?.laps || TOTAL_LAPS;
    this.qualifyMaxPosition = trackConfig?.qualifyMaxPosition || 3;
    this.totalRaceDistance = trackConfig?.totalRaceDistance || 0;
    this.totalRaceTime = 0;
    this.currentLapTime = 0;
    this.lastLapTime = null;
    this.finishRank = null;
    this.finalStandings = null;
  }

  // Aliases ergonômicos para interoperabilidade com módulos de split-screen / engine
  get playerX() {
    return this.x;
  }

  set playerX(val) {
    this.x = val;
  }

  get offRoad() {
    return this.isOffRoad;
  }

  get hillOffset() {
    return this.mountainOffset;
  }

  set hillOffset(val) {
    this.mountainOffset = val;
  }

  get treeOffset() {
    return this.cityOffset;
  }

  set treeOffset(val) {
    this.cityOffset = val;
  }

  get lapTime() {
    return this.currentLapTime;
  }

  get totalTime() {
    return this.totalRaceTime;
  }

  get finished() {
    return this.isRaceFinished;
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

  get fuelPercent() {
    return clamp(this.fuel / Math.max(1, this.maxFuel), 0, 1);
  }

  get isLowFuel() {
    return this.fuel > 0 && this.fuel < LOW_FUEL_THRESHOLD;
  }

  get isOutOfFuel() {
    return this.fuel <= 0;
  }

  get nitroPercent() {
    return clamp(this.nitro / Math.max(1, this.maxNitro), 0, 1);
  }

  consumeEvents() {
    if (this._events.length === 0) return [];
    const batch = this._events;
    this._events = [];
    return batch;
  }

  _emitEvent(type, payload = {}) {
    this._events.push({ type, playerId: this.id, playerIndex: this.playerIndex, ...payload });
  }

  /**
   * Atualiza o estado facial individual deste jogador (usado pelos retratos P1/P2).
   */
  setFaceState(state, durationMs = 2000) {
    this.faceState = state || 'NEUTRAL';
    this.faceTimer = durationMs > 0 ? durationMs / 1000 : 0;
  }

  /**
   * Força a finalização da corrida para este jogador (ex: fim do timer de 10s em 2P).
   */
  forceFinish(track, otherPlayers = []) {
    if (this.isRaceFinished) return;
    const qualified = this.racePosition <= this.qualifyMaxPosition;
    this.raceResult = qualified ? 'WIN' : 'LOSE';
    this.finishRank = this.racePosition;
    this.finalStandings = this._buildStandings(track, otherPlayers);
    this.setFaceState(this.raceResult === 'WIN' ? 'WIN' : 'LOSE', 0);
    this._emitEvent(this.raceResult, {
      reason: 'FINISH_TIMEOUT',
      position: this.racePosition,
      standings: this.finalStandings,
    });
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

  /**
   * Atualiza o veículo parado no grid durante o 'COUNTDOWN': permite acelerar em
   * ponto morto (subindo o conta-giros/LEDs e gerando trepidação/fumaça nos pneus)
   * sem sair do lugar até o sinal verde.
   */
  updateCountdown(dt, input, sound = null) {
    this.speed = 0;
    this.gear = 'N';
    this.isBraking = Boolean(input.brake);
    this.isOffRoad = false;

    if (input.tauntTriggered) {
      this.triggerTaunt(TAUNT_DURATION_SECONDS, sound);
    } else if (this.tauntTimer > 0) {
      this.tauntTimer = Math.max(0, this.tauntTimer - dt);
    }

    if (input.accelerate) {
      this.revLevel = clamp(this.revLevel + dt * 2.8, 0, 1);
      // Pequena oscilação no corte de giro próximo do máximo
      const limiterJitter = this.revLevel > 0.88 ? Math.sin(performance.now() * 0.045) * 0.06 : 0;
      this.gearRpm = clamp(this.revLevel + limiterJitter, 0, 1);
    } else {
      this.revLevel = clamp(this.revLevel - dt * 2.4, 0, 1);
      this.gearRpm = this.revLevel;
    }
  }

  update(dt, input, track, sound = null, otherPlayers = []) {
    if (input.restartTriggered) {
      this.reset(track);
      if (sound) sound.playClick();
      return;
    }

    if (this.faceTimer > 0) {
      this.faceTimer = Math.max(0, this.faceTimer - dt);
      if (this.faceTimer === 0 && !this.isRaceFinished) {
        this.faceState = 'NEUTRAL';
      }
    }

    if (this._pvpCooldown > 0) {
      this._pvpCooldown = Math.max(0, this._pvpCooldown - dt);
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

    if (this.fuelPickupFlashTimer > 0) {
      this.fuelPickupFlashTimer = Math.max(0, this.fuelPickupFlashTimer - dt);
    }

    if (this._nitroSfxCooldown > 0) {
      this._nitroSfxCooldown = Math.max(0, this._nitroSfxCooldown - dt);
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
        this.finalStandings = this._buildStandings(track);
        this._emitEvent('LOSE', {
          reason: 'TIME_OVER',
          position: this.racePosition,
          standings: this.finalStandings,
        });
        if (sound) sound.playTimeOver();
      }
    }

    // Ativação do Nitro (bloqueado se combustível === 0 ou corrida finalizada)
    const wasNitroActive = this.nitroActive;
    const wantsNitro =
      this.raceStarted &&
      !this.isRaceFinished &&
      !this.isOutOfFuel &&
      !input.brake &&
      Boolean(input.nitro) &&
      this.nitro > 0 &&
      (input.accelerate || this.speed > 50);

    this.nitroActive = wantsNitro;
    if (this.nitroActive) {
      this.nitro = Math.max(0, this.nitro - NITRO_DRAIN_RATE * dt);
      if (this.nitro <= 0) {
        this.nitroActive = false;
      }
      if (!wasNitroActive && this.nitroActive) {
        this._emitEvent('NITRO_START');
        if (this._nitroSfxCooldown <= 0 && sound) {
          sound.playNitroStart();
          this._nitroSfxCooldown = 0.5;
        }
      }
    }

    // Transição suave (0..1) para efeito visual de câmera/FOV e linhas de velocidade
    const targetBlend = this.nitroActive ? 1 : 0;
    this.nitroBlend = clamp(
      this.nitroBlend + (targetBlend - this.nitroBlend) * Math.min(1, dt * (this.nitroActive ? 8 : 5)),
      0,
      1,
    );

    if (this.raceStarted && !this.isRaceFinished) {
      this.totalRaceTime += dt;

      // Consumo proporcional à velocidade atual (dobra durante o uso do Nitro; parado = 0)
      if (this.speed > 0 && this.fuel > 0) {
        const fuelRate = this.nitroActive ? this.fuelConsumptionRate * 2 : this.fuelConsumptionRate;
        const speedLoad = Math.min(1.4, speedPercent);
        const burn = fuelRate * (0.15 + 0.85 * speedLoad) * dt;
        this.fuel = Math.max(0, this.fuel - burn);

        if (this.fuel <= 0 && !this._emptyFuelWarned) {
          this._emptyFuelWarned = true;
          this._lowFuelWarned = true;
          this.nitroActive = false;
          this._emitEvent('FUEL_EMPTY');
          if (sound) sound.playFuelEmpty();
        } else if (this.fuel > 0 && this.fuel < LOW_FUEL_THRESHOLD && !this._lowFuelWarned) {
          this._lowFuelWarned = true;
          this._emitEvent('FUEL_LOW', { fuel: this.fuel });
        }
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

    // Acceleration / braking / coasting (com Nitro +38% e perda de potência em fuel === 0)
    const effectiveMaxSpeed = this.isOutOfFuel
      ? PHYSICS.MAX_SPEED * EMPTY_FUEL_SPEED_FACTOR
      : this.nitroActive
        ? PHYSICS.MAX_SPEED * NITRO_SPEED_FACTOR
        : PHYSICS.MAX_SPEED;
    const effectiveAccel = this.isOutOfFuel
      ? PHYSICS.ACCEL * EMPTY_FUEL_ACCEL_FACTOR
      : this.nitroActive
        ? PHYSICS.ACCEL * NITRO_ACCEL_FACTOR
        : PHYSICS.ACCEL;

    this.isBraking = Boolean(!this.isRaceFinished && input.brake && this.speed > 50);
    if (this.isRaceFinished) {
      this.speed = accelerate(this.speed, PHYSICS.OFF_ROAD_DECEL, dt);
    } else if (input.brake) {
      this.speed = accelerate(this.speed, PHYSICS.BREAKING, dt);
    } else if (this.isOutOfFuel && this.speed > effectiveMaxSpeed) {
      // Sem combustível: perde velocidade suavemente até o limite reduzido (30%)
      this.speed = Math.max(effectiveMaxSpeed, accelerate(this.speed, PHYSICS.DECEL * 1.45, dt));
    } else if (this.nitroActive) {
      this.speed = accelerate(this.speed, effectiveAccel, dt);
    } else if (this.speed > PHYSICS.MAX_SPEED) {
      // Retorno suave ao limite normal após soltar o nitro
      this.speed = Math.max(PHYSICS.MAX_SPEED, accelerate(this.speed, PHYSICS.DECEL * 1.35, dt));
    } else if (input.accelerate) {
      this.speed = accelerate(this.speed, effectiveAccel, dt);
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

    // Colisão P1 vs P2 (bump lateral + perda proporcional de velocidade + reação ANGRY)
    if (this.raceStarted && !this.isRaceFinished && otherPlayers.length > 0 && this._pvpCooldown <= 0) {
      for (let i = 0; i < otherPlayers.length; i++) {
        const other = otherPlayers[i];
        if (!other || other === this || other.isRaceFinished) continue;

        let dz = Math.abs(this.position - other.position);
        if (dz > track.trackLength * 0.5) {
          dz = track.trackLength - dz;
        }

        if (
          dz <= track.segmentLength * 1.15 &&
          overlap(this.x, PLAYER_COLLISION_WIDTH, other.x, PLAYER_COLLISION_WIDTH, 0.88)
        ) {
          const pushDir = this.x === other.x ? (this.playerIndex === 0 ? -1 : 1) : this.x < other.x ? -1 : 1;
          const bumpStrength = 0.26;

          this.x = clamp(this.x + pushDir * bumpStrength, -PHYSICS.MAX_LATERAL_X, PHYSICS.MAX_LATERAL_X);
          other.x = clamp(other.x - pushDir * bumpStrength, -PHYSICS.MAX_LATERAL_X, PHYSICS.MAX_LATERAL_X);

          // Perda de velocidade proporcional ao impacto
          if (this.speed >= other.speed) {
            this.speed *= 0.82;
            other.speed *= 0.91;
          } else {
            this.speed *= 0.91;
            other.speed *= 0.82;
          }

          this._pvpCooldown = 0.35;
          other._pvpCooldown = 0.35;

          this.hudFlash = 'danger';
          other.hudFlash = 'danger';
          this.setFaceState('ANGRY', 2000);
          other.setFaceState('ANGRY', 2000);

          this._triggerCrash(sound, 'player');
          other._triggerCrash(null, 'player');
          collided = true;
          break;
        }
      }
    }

    // Coleta de galões de combustível na pista (checa segmento atual e o próximo para boa resposta em alta velocidade)
    if (this.raceStarted && !this.isRaceFinished) {
      const nextSegment = track.segments[(playerSegment.index + 1) % track.segments.length];
      const candidateSegments = [playerSegment, nextSegment];
      for (let s = 0; s < candidateSegments.length; s++) {
        const seg = candidateSegments[s];
        if (!seg?.pickups?.length) continue;
        for (let i = 0; i < seg.pickups.length; i++) {
          const pickup = seg.pickups[i];
          if (pickup.collected) continue;
          const pickupW = pickup.source.w * SPRITE_BASE_SCALE;
          if (overlap(this.x, PLAYER_COLLISION_WIDTH, pickup.offset, pickupW, 1.15)) {
            this._collectFuelPickup(pickup, sound);
          }
        }
      }
    }

    // Clamp bounds (permite ultrapassar MAX_SPEED durante o Nitro até +38%)
    this.x = clamp(this.x, -PHYSICS.MAX_LATERAL_X, PHYSICS.MAX_LATERAL_X);
    const hardSpeedCap = this.isOutOfFuel
      ? Math.max(this.speed, effectiveMaxSpeed)
      : PHYSICS.MAX_SPEED * NITRO_SPEED_FACTOR;
    this.speed = clamp(this.speed, 0, Math.min(hardSpeedCap, Math.max(this.speed, effectiveMaxSpeed)));

    // Atualiza marcha (N / 1-5) e RPM dinâmico por marcha
    this.revLevel = 0;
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

      const prevRacePos = this.racePosition;
      if (track.racers?.length || otherPlayers.length > 0) {
        let aheadCount = 0;
        if (track.racers?.length) {
          for (let i = 0; i < track.racers.length; i++) {
            if ((track.racers[i].totalDistance || 0) > this.totalDistance) {
              aheadCount += 1;
            }
          }
        }
        // Compara também contra os outros jogadores humanos (P1 vs P2)
        for (let i = 0; i < otherPlayers.length; i++) {
          const other = otherPlayers[i];
          if (!other || other === this) continue;
          if (
            other.totalDistance > this.totalDistance ||
            (other.totalDistance === this.totalDistance && other.playerIndex < this.playerIndex)
          ) {
            aheadCount += 1;
          }
        }
        this.racePosition = clamp(aheadCount + 1, 1, TOTAL_RACERS);
      } else {
        const progressRatio = clamp(this.totalDistance / Math.max(1, track.totalRaceDistance), 0, 1);
        this.racePosition = clamp(Math.max(1, Math.round(TOTAL_RACERS - progressRatio * (TOTAL_RACERS - 1))), 1, TOTAL_RACERS);
      }

      if (this.racePosition < prevRacePos || overtookRival) {
        this.setFaceState('LAUGH', 2000);
        this._emitEvent('OVERTAKE', { position: this.racePosition });
      } else if (this.racePosition > prevRacePos || overtakenByRival) {
        this.setFaceState('ANGRY', 2000);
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

    // Condição definitiva de fim de corrida ao atingir 100% do percurso (linha de chegada)
    const targetRaceDist = track.totalRaceDistance || track.trackLength * this.totalLaps;
    if (this.raceStarted && !this.isRaceFinished && this.totalDistance >= targetRaceDist) {
      const qualified = this.racePosition <= this.qualifyMaxPosition;
      this.raceResult = qualified ? 'WIN' : 'LOSE';
      this.finishRank = this.racePosition;
      if (qualified) {
        this.score += Math.max(1, this.qualifyMaxPosition + 1 - this.racePosition) * 1800;
      }
      this.finalStandings = this._buildStandings(track, otherPlayers);
      this.setFaceState(this.raceResult === 'WIN' ? 'WIN' : 'LOSE', 0);
      this._emitEvent(this.raceResult, {
        reason: qualified ? 'QUALIFIED' : 'OUT_OF_CUTOFF',
        position: this.racePosition,
        standings: this.finalStandings,
      });
      if (sound) {
        if (qualified) sound.playCheckpoint();
        else sound.playTimeOver();
      }
    }

    // Lap timer + bônus de tempo ao completar volta intermediária
    if (this.position > PLAYER_Z) {
      if (this.currentLapTime > 0 && startPosition < PLAYER_Z) {
        this.lastLapTime = this.currentLapTime;
        this.currentLapTime = 0;

        if (this.bestLapTime === null || this.lastLapTime < this.bestLapTime) {
          this.bestLapTime = this.lastLapTime;
          this._saveBestLap(this.bestLapTime);
        }

        if (!this.isRaceFinished && this.lap < this.totalLaps) {
          this.lap += 1;
          if (track.resetPickups) {
            track.resetPickups();
          }
          this._grantCheckpoint(LAP_BONUS_SECONDS, 2500, sound);
        }
      } else if (!this.isRaceFinished && (this.speed > 0 || this.currentLapTime > 0)) {
        this.currentLapTime += dt;
      }
    }
  }

  _buildStandings(track, otherPlayers = []) {
    const targetDist = track.totalRaceDistance || track.trackLength * this.totalLaps;
    const isMultiplayer = otherPlayers.length > 0;
    const entries = [
      {
        racerId: this.id,
        name: isMultiplayer ? `${this.characterName || 'P1'} (P${this.playerIndex + 1})` : this.characterName || 'VOCÊ',
        isPlayer: true,
        playerIndex: this.playerIndex,
        finishRank: this.finishRank,
        distance: this.totalDistance,
        progress: clamp(this.totalDistance / Math.max(1, targetDist), 0, 1),
      },
    ];

    for (let i = 0; i < otherPlayers.length; i++) {
      const other = otherPlayers[i];
      if (!other || other === this) continue;
      entries.push({
        racerId: other.id,
        name: `${other.characterName || `P${other.playerIndex + 1}`} (P${other.playerIndex + 1})`,
        isPlayer: true,
        playerIndex: other.playerIndex,
        finishRank: other.finishRank,
        distance: other.totalDistance || 0,
        progress: clamp((other.totalDistance || 0) / Math.max(1, targetDist), 0, 1),
      });
    }

    if (track.racers?.length) {
      for (let i = 0; i < track.racers.length; i++) {
        const r = track.racers[i];
        entries.push({
          racerId: r.racerId || `rival_${i + 1}`,
          name: r.name || `RIVAL ${i + 1}`,
          isPlayer: false,
          finishRank: null,
          distance: r.totalDistance || 0,
          progress: clamp((r.totalDistance || 0) / Math.max(1, targetDist), 0, 1),
        });
      }
    }

    entries.sort((a, b) => b.distance - a.distance);
    return entries.map((item, idx) => ({
      position: idx + 1,
      ...item,
    }));
  }

  _collectFuelPickup(pickup, sound) {
    pickup.collected = true;
    const amount = pickup.source?.fuelAmount || DEFAULT_FUEL_PICKUP_AMOUNT;
    this.fuel = Math.min(this.maxFuel, this.fuel + amount);
    if (this.fuel > 0) this._emptyFuelWarned = false;
    if (this.fuel >= LOW_FUEL_THRESHOLD) this._lowFuelWarned = false;

    this.fuelPickupFlashTimer = 1.25;
    this.fuelPickupBurst += 1;
    this.score += 300;
    this._emitEvent('FUEL_PICKUP', { amount, fuel: this.fuel });
    if (sound) sound.playFuelPickup();
  }

  _triggerCrash(sound, target = 'rival') {
    if (this.crashTimer <= 0.15) {
      if (sound) sound.playCollision();
      this._emitEvent('COLLISION', { target });
    }
    this.crashTimer = 0.45;
  }

  _grantCheckpoint(bonusSeconds, bonusScore, sound) {
    // Recarrega +1 segmento de Nitro ao passar pelo checkpoint com folga de tempo (> 10s)
    if (this.timeRemaining > 10 && this.nitro < this.maxNitro) {
      this.nitro = Math.min(this.maxNitro, this.nitro + NITRO_CHECKPOINT_BONUS);
      this._emitEvent('NITRO_RECHARGE', { amount: NITRO_CHECKPOINT_BONUS });
    }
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

/**
 * Atualiza física, combustível, nitro, pickups, curvas, fora-da-pista,
 * colisões (rivais + P1 vs P2) e classificação de um único jogador.
 *
 * @param {Player} player
 * @param {object} input
 * @param {number} dt
 * @param {object} track
 * @param {Array<object>} _rivals
 * @param {Array<Player>} [otherPlayers=[]]
 * @param {object | null} [sound=null]
 */
export function updatePlayer(player, input, dt, track, _rivals = [], otherPlayers = [], sound = null) {
  player.update(dt, input, track, sound, otherPlayers);
}

/**
 * Fábrica modular de estado individual por jogador (P1 / P2).
 * Encapsula física, posição, recursos (fuel/nitro), voltas e estado visual/HUD.
 *
 * @param {number} playerIndex - 0 para P1 ('p1'), 1 para P2 ('p2')
 * @param {string} [characterId=DEFAULT_CHARACTER_ID]
 * @param {number} [startZ=0]
 * @param {number} [startX=0]
 * @param {object | null} [trackConfig=null]
 * @returns {Player}
 */
export function createPlayerState(
  playerIndex = 0,
  characterId = DEFAULT_CHARACTER_ID,
  startZ = 0,
  startX = 0,
  trackConfig = null,
) {
  const character = getCharacterById(characterId);
  const player = new Player(character, { playerIndex, startZ, startX });
  if (trackConfig) {
    player.reset(trackConfig, { startZ, startX });
  }
  return player;
}
