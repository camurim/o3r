import { DEFAULT_CHARACTER_ID, getAvailableCharacters } from '../config/characters.js';
import { GAME_CONFIG, MAX_SPEED, PLAYER_Z } from '../config/constants.js';
import { SCENERY_SPRITES, SPRITE_GROUPS } from '../config/sprites.js';
import { ROAD_COLORS } from '../config/theme.js';
import { DEFAULT_TRACK_ID, getTrackPalette } from '../config/tracks.js';
import { TrackStorage } from '../engine/TrackStorage.js';
import { easeIn, easeInOut, randomChoice, randomInt } from '../engine/math.js';

export const ROAD_PRESETS = Object.freeze({
  LENGTH: { NONE: 0, SHORT: 25, MEDIUM: 50, LONG: 100 },
  HILL: { NONE: 0, LOW: 20, MEDIUM: 40, HIGH: 60 },
  CURVE: { NONE: 0, EASY: 2, MEDIUM: 4, HARD: 6 },
});

function resolvePreset(value, table, fallback) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const key = value.toUpperCase();
    if (key in table) return table[key];
  }
  return fallback;
}

/**
 * Interpretador declarativo de pistas em JSON.
 * Converte o array `trackJson.segments` em chamadas sequenciais ao TrackBuilder
 * utilizando as constantes ROAD_PRESETS (LENGTH, CURVE, HILL).
 *
 * @param {object} trackJson
 * @param {TrackBuilder} builder
 */
export function buildTrackFromJSON(trackJson, builder) {
  const { LENGTH, CURVE, HILL } = ROAD_PRESETS;
  const pieces = Array.isArray(trackJson?.segments) ? trackJson.segments : [];

  for (let i = 0; i < pieces.length; i++) {
    const item = pieces[i];
    if (!item || typeof item !== 'object') continue;

    switch (item.type) {
      case 'straight': {
        const len = resolvePreset(item.length, LENGTH, LENGTH.MEDIUM);
        builder.addStraight(len);
        break;
      }
      case 'curve': {
        const len = resolvePreset(item.length, LENGTH, LENGTH.MEDIUM);
        const curveMag = resolvePreset(item.curve, CURVE, CURVE.MEDIUM);
        const dir = item.direction === -1 ? -1 : 1;
        const hillMag = resolvePreset(item.hill, HILL, HILL.NONE);
        const hillDir = item.hillDirection === -1 ? -1 : 1;
        builder.addCurve(len, curveMag * dir, hillMag * hillDir);
        break;
      }
      case 'hill': {
        const len = resolvePreset(item.length, LENGTH, LENGTH.MEDIUM);
        const hillMag = resolvePreset(item.hill, HILL, HILL.MEDIUM);
        const dir = item.direction === -1 ? -1 : 1;
        builder.addHill(len, hillMag * dir);
        break;
      }
      case 'rollingHills': {
        const len = resolvePreset(item.length, LENGTH, LENGTH.SHORT);
        const hillMag = resolvePreset(item.hill, HILL, HILL.LOW);
        builder.addLowRollingHills(len, hillMag);
        break;
      }
      case 'downhillToEnd': {
        const len = resolvePreset(item.length, LENGTH, 160);
        builder.addDownhillToEnd(len);
        break;
      }
      default:
        console.warn(`[buildTrackFromJSON] Tipo de segmento desconhecido ignorado: "${item.type}".`);
        break;
    }
  }
}

/**
 * Procedural pseudo-3D track generator.
 * Builds straights, gentle & sharp curves, S-curves, rolling hills, bumps,
 * and a seamless closing downhill back to y=0.
 */
export class TrackBuilder {
  constructor(segmentLength = GAME_CONFIG.SEGMENT_LENGTH, rumbleLength = GAME_CONFIG.RUMBLE_LENGTH) {
    this.segmentLength = segmentLength;
    this.rumbleLength = rumbleLength;
    this.roadColors = ROAD_COLORS;
    this.segments = [];
  }

  lastY() {
    return this.segments.length === 0 ? 0 : this.segments[this.segments.length - 1].p2.world.y;
  }

  addSegment(curve, y) {
    const n = this.segments.length;
    this.segments.push({
      index: n,
      p1: {
        world: { x: 0, y: this.lastY(), z: n * this.segmentLength },
        camera: { x: 0, y: 0, z: 0 },
        screen: { x: 0, y: 0, w: 0, scale: 0 },
      },
      p2: {
        world: { x: 0, y, z: (n + 1) * this.segmentLength },
        camera: { x: 0, y: 0, z: 0 },
        screen: { x: 0, y: 0, w: 0, scale: 0 },
      },
      curve,
      sprites: [],
      pickups: [],
      cars: [],
      fog: 1,
      clip: 0,
      looped: false,
      color: Math.floor(n / this.rumbleLength) % 2 ? this.roadColors.DARK : this.roadColors.LIGHT,
    });
  }

  addSprite(segmentIndex, spriteDef, offset) {
    const seg = this.segments[segmentIndex];
    if (seg) {
      seg.sprites.push({ source: spriteDef, offset });
    }
  }

  addPickup(segmentIndex, spriteDef, offset, id) {
    const seg = this.segments[segmentIndex];
    if (seg) {
      const pickup = {
        id,
        source: spriteDef,
        offset,
        collected: false,
      };
      seg.pickups.push(pickup);
      return pickup;
    }
    return null;
  }

  addRoad(enter, hold, leave, curve, y) {
    const startY = this.lastY();
    const endY = startY + Math.trunc(y || 0) * this.segmentLength;
    const total = enter + hold + leave;

    for (let n = 0; n < enter; n++) {
      this.addSegment(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
    }
    for (let n = 0; n < hold; n++) {
      this.addSegment(curve, easeInOut(startY, endY, (enter + n) / total));
    }
    for (let n = 0; n < leave; n++) {
      this.addSegment(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
    }
  }

  addStraight(num = ROAD_PRESETS.LENGTH.MEDIUM) {
    this.addRoad(num, num, num, 0, 0);
  }

  addHill(num = ROAD_PRESETS.LENGTH.MEDIUM, height = ROAD_PRESETS.HILL.MEDIUM) {
    this.addRoad(num, num, num, 0, height);
  }

  addCurve(num = ROAD_PRESETS.LENGTH.MEDIUM, curve = ROAD_PRESETS.CURVE.MEDIUM, height = ROAD_PRESETS.HILL.NONE) {
    this.addRoad(num, num, num, curve, height);
  }

  addLowRollingHills(num = ROAD_PRESETS.LENGTH.SHORT, height = ROAD_PRESETS.HILL.LOW) {
    const { CURVE } = ROAD_PRESETS;
    this.addRoad(num, num, num, 0, height / 2);
    this.addRoad(num, num, num, 0, -height);
    this.addRoad(num, num, num, CURVE.EASY, height);
    this.addRoad(num, num, num, 0, 0);
    this.addRoad(num, num, num, -CURVE.EASY, height / 2);
    this.addRoad(num, num, num, 0, 0);
  }

  addSCurves() {
    const { LENGTH, CURVE, HILL } = ROAD_PRESETS;
    this.addRoad(LENGTH.MEDIUM, LENGTH.MEDIUM, LENGTH.MEDIUM, -CURVE.EASY, HILL.NONE);
    this.addRoad(LENGTH.MEDIUM, LENGTH.MEDIUM, LENGTH.MEDIUM, CURVE.MEDIUM, HILL.MEDIUM);
    this.addRoad(LENGTH.MEDIUM, LENGTH.MEDIUM, LENGTH.MEDIUM, CURVE.EASY, -HILL.LOW);
    this.addRoad(LENGTH.MEDIUM, LENGTH.MEDIUM, LENGTH.MEDIUM, -CURVE.EASY, HILL.MEDIUM);
    this.addRoad(LENGTH.MEDIUM, LENGTH.MEDIUM, LENGTH.MEDIUM, -CURVE.MEDIUM, -HILL.MEDIUM);
  }

  addBumps() {
    this.addRoad(10, 10, 10, 0, 5);
    this.addRoad(10, 10, 10, 0, -2);
    this.addRoad(10, 10, 10, 0, -5);
    this.addRoad(10, 10, 10, 0, 8);
    this.addRoad(10, 10, 10, 0, 5);
    this.addRoad(10, 10, 10, 0, -7);
    this.addRoad(10, 10, 10, 0, 5);
    this.addRoad(10, 10, 10, 0, -2);
  }

  addDownhillToEnd(num = 160) {
    this.addRoad(num, num, num, -ROAD_PRESETS.CURVE.EASY, -this.lastY() / this.segmentLength);
  }

  /**
   * Constrói uma pista a partir de um objeto JSON declarativo ou de um id
   * registrado em TrackStorage (oficiais + customizadas).
   *
   * @param {string | object} [trackOrId=DEFAULT_TRACK_ID]
   * @param {object} [options]
   * @param {string} [options.playerCharacterId=DEFAULT_CHARACTER_ID]
   * @param {Array<object> | null} [options.fixedRoster=null]
   * @param {number} [options.roundIndex=0]
   */
  buildTrack(
    trackOrId = DEFAULT_TRACK_ID,
    {
      playerCharacterId = DEFAULT_CHARACTER_ID,
      playerCharacterIds = null,
      playerCount = 1,
      fixedRoster = null,
      aiDifficulty = null,
      qualifyMaxPosition = 3,
    } = {},
  ) {
    const trackConfig =
      trackOrId && typeof trackOrId === 'object' ? trackOrId : TrackStorage.getById(trackOrId);
    const resolvedPalette = trackConfig.palette || getTrackPalette(trackConfig.paletteId);
    const roadPalette = resolvedPalette?.road || ROAD_COLORS;

    this.roadColors = roadPalette;
    this.segments = [];

    if (Array.isArray(trackConfig.segments)) {
      buildTrackFromJSON(trackConfig, this);
    } else if (typeof trackConfig.segmentsBuilder === 'function') {
      trackConfig.segmentsBuilder(this, ROAD_PRESETS);
    }

    const trackLength = this.segments.length * this.segmentLength;

    // Mark start and finish lines
    const startIdx = Math.floor(PLAYER_Z / this.segmentLength) % this.segments.length;
    if (this.segments[startIdx + 2]) this.segments[startIdx + 2].color = roadPalette.START;
    if (this.segments[startIdx + 3]) this.segments[startIdx + 3].color = roadPalette.START;

    for (let n = 0; n < this.rumbleLength; n++) {
      const idx = this.segments.length - 1 - n;
      if (this.segments[idx]) this.segments[idx].color = roadPalette.FINISH;
    }

    // Marca 3 checkpoints intermediários estilo OutRun ao longo do circuito (25%, 50%, 75%)
    const checkpointFractions = [0.25, 0.5, 0.75];
    const checkpoints = checkpointFractions.map((fraction, idx) => {
      const segIndex = Math.floor(this.segments.length * fraction);
      for (let offset = 0; offset < 2; offset++) {
        if (this.segments[segIndex + offset]) {
          this.segments[segIndex + offset].color = roadPalette.CHECKPOINT;
        }
      }
      return {
        id: idx + 1,
        segmentIndex: segIndex,
        z: segIndex * this.segmentLength,
        bonusSeconds: 12,
      };
    });

    // Popula placas, vegetação, obstáculos, galões de combustível e carros rivais
    // Em 1P: 9 rivais IA (10 carros no total). Em 2P: 8 rivais IA + P1 e P2 (10 carros no total).
    const humanIds =
      Array.isArray(playerCharacterIds) && playerCharacterIds.length > 0
        ? playerCharacterIds.slice(0, Math.max(1, playerCount))
        : [playerCharacterId];
    const aiGridSlots = Math.max(1, 10 - humanIds.length);

    this._populateScenery(checkpoints);
    const pickups = this._populateFuelPickups();
    const { cars, racers } = this._populateRivals(
      trackConfig.rivalCount || 28,
      humanIds,
      fixedRoster,
      aiDifficulty,
      aiGridSlots,
    );
    const laps = trackConfig.laps || 2;

    return {
      id: trackConfig.id,
      name: trackConfig.name,
      difficulty: trackConfig.difficulty,
      laps,
      initialTime: trackConfig.initialTime || 45,
      qualifyMaxPosition,
      paletteId: trackConfig.paletteId || resolvedPalette.id,
      palette: resolvedPalette,
      isCustom: Boolean(trackConfig.isCustom),
      segments: this.segments,
      segmentLength: this.segmentLength,
      trackLength,
      totalRaceDistance: trackLength * laps,
      checkpoints,
      pickups,
      cars,
      racers,
      resetPickups: () => {
        for (let i = 0; i < pickups.length; i++) {
          pickups[i].collected = false;
        }
      },
      findSegment: (z) => {
        const count = this.segments.length;
        const rawIndex = Math.floor(z / this.segmentLength);
        const wrappedIndex = ((rawIndex % count) + count) % count;
        return this.segments[wrappedIndex];
      },
    };
  }

  /**
   * Alias de compatibilidade que constrói a pista padrão.
   */
  buildTestTrack() {
    return this.buildTrack(DEFAULT_TRACK_ID);
  }

  _populateFuelPickups() {
    const total = this.segments.length;
    const pickups = [];
    if (total < 60) return pickups;

    // Distribui 6 galões de combustível por volta em pontos estratégicos (esquerda, centro e direita)
    const count = Math.max(4, Math.min(8, Math.round(total / 260)));
    const lanePattern = [-0.62, 0.58, 0.0, -0.58, 0.62, 0.0];
    const startMargin = 45;
    const endMargin = 30;
    const usableSpan = Math.max(40, total - startMargin - endMargin);

    for (let i = 0; i < count; i++) {
      const fraction = (i + 0.5) / count;
      const segIndex = Math.min(total - endMargin, Math.floor(startMargin + usableSpan * fraction));
      const offset = lanePattern[i % lanePattern.length];
      const pickup = this.addPickup(segIndex, SCENERY_SPRITES.FUEL_CAN, offset, `fuel_${i + 1}`);
      if (pickup) pickups.push(pickup);
    }

    return pickups;
  }

  _populateScenery(checkpoints) {
    const total = this.segments.length;
    const { BILLBOARDS, PLANTS, OBSTACLES } = SPRITE_GROUPS;

    // Billboards em sequência na reta inicial (estilo OutRun)
    for (let n = 18; n < 130; n += 26) {
      const bb = BILLBOARDS[Math.floor(n / 26) % BILLBOARDS.length];
      this.addSprite(n, bb, -1.25);
    }

    // Par de billboards marcando cada checkpoint
    for (const cp of checkpoints) {
      const idx = Math.max(0, cp.segmentIndex - 2);
      this.addSprite(idx, SCENERY_SPRITES.BILLBOARD_O3R, -1.2);
      this.addSprite(idx, SCENERY_SPRITES.BILLBOARD_O3R, 1.2);
    }

    // Palmeiras próximas à reta inicial (lado direito)
    for (let n = 12; n < 180; n += 6) {
      this.addSprite(n, SCENERY_SPRITES.PALM_TREE, 1.15 + Math.random() * 0.45);
      if (n % 12 === 0) {
        this.addSprite(n, SCENERY_SPRITES.PALM_TREE, 2.0 + Math.random() * 1.4);
      }
    }

    // Vegetação variada + billboards distribuídos ao longo de todo o circuito
    for (let n = 140; n < total - 20; n += 5) {
      const side = n % 10 === 0 ? -1 : 1;
      const plant = randomChoice(PLANTS);
      this.addSprite(n, plant, side * (1.25 + Math.random() * 2.2));

      if (n % 55 === 0) {
        this.addSprite(n, randomChoice(BILLBOARDS), -side * 1.22);
      }

      // Obstáculos ocasionais bem próximos ao acostamento (penalizam sair da pista)
      if (n % 35 === 0) {
        this.addSprite(n + randomInt(0, 2), randomChoice(OBSTACLES), side * 1.18);
      }
    }
  }

  _populateRivals(
    count,
    playerCharacterIds = [DEFAULT_CHARACTER_ID],
    fixedRoster = null,
    aiDifficulty = null,
    maxAiGridCount = 9,
  ) {
    const cars = [];
    const racers = [];
    const total = this.segments.length;
    const { RIVALS } = SPRITE_GROUPS;
    const startIdx = Math.floor(PLAYER_Z / this.segmentLength) % total;
    const excludedIds = new Set(
      Array.isArray(playerCharacterIds) ? playerCharacterIds : [playerCharacterIds],
    );

    const PLACEHOLDER_RIVAL_NAMES = [
      'CEO DO CAFÉ',
      'TECH LEAD TURBO',
      'SCRUM MASTER',
      'DIRETOR DE RH',
      'DEV FULLSTACK',
      'GERENTE DE TI',
      'ANALISTA SÊNIOR',
      'SUPORTE N3',
      'ESTAGIÁRIO FLASH',
    ];

    const gridCount = Math.min(maxAiGridCount, count);
    let gridRoster = [];

    if (Array.isArray(fixedRoster) && fixedRoster.length > 0) {
      gridRoster = fixedRoster.slice(0, gridCount);
    } else {
      // Personagens selecionáveis NÃO escolhidos por P1 nem P2 têm prioridade no grid de 10
      const characterRivals = getAvailableCharacters().filter((c) => !excludedIds.has(c.id));

      for (let i = 0; i < Math.min(gridCount, characterRivals.length); i++) {
        const char = characterRivals[i];
        gridRoster.push({
          id: `rival_${char.id}`,
          characterId: char.id,
          name: char.name.toUpperCase(),
          isCharacterRival: true,
          sprite: RIVALS[i % RIVALS.length],
          basePace: 0.72 + (i % 3) * 0.04,
        });
      }

      let placeholderIdx = 0;
      while (gridRoster.length < gridCount) {
        const slot = gridRoster.length;
        gridRoster.push({
          id: `rival_placeholder_${placeholderIdx + 1}`,
          characterId: null,
          name: PLACEHOLDER_RIVAL_NAMES[placeholderIdx % PLACEHOLDER_RIVAL_NAMES.length],
          isCharacterRival: false,
          sprite: RIVALS[placeholderIdx % RIVALS.length],
          basePace: 0.52 + (slot / Math.max(1, gridCount - 1)) * 0.30,
        });
        placeholderIdx += 1;
      }
    }

    // Multiplicador progressivo de velocidade/agressividade e reação na largada (Campeonato)
    const speedMultiplier = aiDifficulty?.speedMultiplier ?? 1.0;
    const maxReactionDelay = aiDifficulty?.maxReactionDelay ?? 0.4;
    const steerAggression = aiDifficulty?.steerAggression ?? 1.0;

    // Posiciona os 9 competidores no grid (mantendo nomes, sprites e personalidade consistentes)
    for (let i = 0; i < gridRoster.length; i++) {
      const entry = gridRoster[i];
      const aheadSegments = 5 + i * 3;
      const segIndex = (startIdx + aheadSegments) % total;
      const z = segIndex * this.segmentLength;
      const laneOffset = i % 2 === 0 ? -0.52 : 0.52;
      const basePace =
        entry.basePace ??
        (entry.isCharacterRival ? 0.74 + (i % 3) * 0.03 : 0.54 + (i / Math.max(1, gridCount - 1)) * 0.28);
      const targetSpeed = MAX_SPEED * Math.min(0.95, basePace * speedMultiplier);

      const car = {
        id: i + 1,
        racerId: entry.id || `rival_${i + 1}`,
        characterId: entry.characterId,
        name: entry.name,
        isCharacterRival: entry.isCharacterRival,
        isRacer: true,
        offset: laneOffset,
        z,
        totalDistance: aheadSegments * this.segmentLength,
        percent: 0,
        sprite: entry.sprite || RIVALS[i % RIVALS.length],
        speed: 0,
        targetSpeed,
        steerAggression,
        reactionDelay: Math.random() * maxReactionDelay,
        launchElapsed: 0,
      };

      this.segments[segIndex].cars.push(car);
      cars.push(car);
      racers.push(car);
    }

    // Demais carros atuam como tráfego extra distribuído ao longo do circuito
    const remaining = count - gridCount;
    for (let i = 0; i < remaining; i++) {
      const segIndex = 45 + Math.floor(((total - 60) / Math.max(1, remaining)) * i) + randomInt(-4, 4);
      const clampedSeg = Math.max(40, Math.min(total - 10, segIndex));
      const z = clampedSeg * this.segmentLength;
      const sprite = randomChoice(RIVALS);
      const offset = randomChoice([-0.68, 0, 0.68]) + (Math.random() * 0.14 - 0.07);
      const targetSpeed = MAX_SPEED * (sprite.speedFactor + Math.random() * 0.12);

      const car = {
        id: gridCount + i + 1,
        characterId: null,
        name: `TRÁFEGO ${i + 1}`,
        isCharacterRival: false,
        isRacer: false,
        offset,
        z,
        totalDistance: clampedSeg * this.segmentLength,
        percent: 0,
        sprite,
        speed: 0,
        targetSpeed,
        reactionDelay: Math.random() * 0.4,
        launchElapsed: 0,
      };

      this.segments[clampedSeg].cars.push(car);
      cars.push(car);
    }

    return { cars, racers };
  }
}
