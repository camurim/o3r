import { GAME_CONFIG, MAX_SPEED, PLAYER_Z } from '../config/constants.js';
import { SCENERY_SPRITES, SPRITE_GROUPS } from '../config/sprites.js';
import { ROAD_COLORS } from '../config/theme.js';
import { easeIn, easeInOut, randomChoice, randomInt } from '../engine/math.js';

export const ROAD_PRESETS = Object.freeze({
  LENGTH: { NONE: 0, SHORT: 25, MEDIUM: 50, LONG: 100 },
  HILL: { NONE: 0, LOW: 20, MEDIUM: 40, HIGH: 60 },
  CURVE: { NONE: 0, EASY: 2, MEDIUM: 4, HARD: 6 },
});

/**
 * Procedural pseudo-3D track generator.
 * Builds straights, gentle & sharp curves, S-curves, rolling hills, bumps,
 * and a seamless closing downhill back to y=0.
 */
export class TrackBuilder {
  constructor(segmentLength = GAME_CONFIG.SEGMENT_LENGTH, rumbleLength = GAME_CONFIG.RUMBLE_LENGTH) {
    this.segmentLength = segmentLength;
    this.rumbleLength = rumbleLength;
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
      cars: [],
      fog: 1,
      clip: 0,
      looped: false,
      color: Math.floor(n / this.rumbleLength) % 2 ? ROAD_COLORS.DARK : ROAD_COLORS.LIGHT,
    });
  }

  addSprite(segmentIndex, spriteDef, offset) {
    const seg = this.segments[segmentIndex];
    if (seg) {
      seg.sprites.push({ source: spriteDef, offset });
    }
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
   * Builds the default O3R sunset test circuit.
   */
  buildTestTrack() {
    const { LENGTH, CURVE, HILL } = ROAD_PRESETS;
    this.segments = [];

    // 1. Opening straight & gentle sunset warm-up
    this.addStraight(LENGTH.SHORT);
    this.addCurve(LENGTH.MEDIUM, CURVE.EASY, HILL.NONE);
    this.addLowRollingHills();

    // 2. Flowing S-curves with elevation
    this.addSCurves();

    // 3. Sharp arcade hairpin right with climb
    this.addCurve(LENGTH.MEDIUM, CURVE.HARD, HILL.LOW);
    this.addStraight(LENGTH.SHORT);

    // 4. Roller-coaster bumps & steep sunset hill
    this.addBumps();
    this.addHill(LENGTH.MEDIUM, HILL.HIGH);

    // 5. Fast sweeping left & sharp chicane
    this.addCurve(LENGTH.LONG, -CURVE.MEDIUM, -HILL.LOW);
    this.addCurve(LENGTH.SHORT, CURVE.HARD, HILL.LOW);
    this.addCurve(LENGTH.SHORT, -CURVE.HARD, -HILL.LOW);

    // 6. Final straight & seamless downhill back to start/finish
    this.addStraight(LENGTH.MEDIUM);
    this.addDownhillToEnd(140);

    const trackLength = this.segments.length * this.segmentLength;

    // Mark start and finish lines
    const startIdx = Math.floor(PLAYER_Z / this.segmentLength) % this.segments.length;
    if (this.segments[startIdx + 2]) this.segments[startIdx + 2].color = ROAD_COLORS.START;
    if (this.segments[startIdx + 3]) this.segments[startIdx + 3].color = ROAD_COLORS.START;

    for (let n = 0; n < this.rumbleLength; n++) {
      const idx = this.segments.length - 1 - n;
      if (this.segments[idx]) this.segments[idx].color = ROAD_COLORS.FINISH;
    }

    // Marca 3 checkpoints intermediários estilo OutRun ao longo do circuito (25%, 50%, 75%)
    const checkpointFractions = [0.25, 0.5, 0.75];
    const checkpoints = checkpointFractions.map((fraction, idx) => {
      const segIndex = Math.floor(this.segments.length * fraction);
      for (let offset = 0; offset < 2; offset++) {
        if (this.segments[segIndex + offset]) {
          this.segments[segIndex + offset].color = ROAD_COLORS.CHECKPOINT;
        }
      }
      return {
        id: idx + 1,
        segmentIndex: segIndex,
        z: segIndex * this.segmentLength,
        bonusSeconds: 12,
      };
    });

    // Popula placas, vegetação, obstáculos e carros rivais lentos
    this._populateScenery(checkpoints);
    const cars = this._populateRivals(28);

    return {
      segments: this.segments,
      segmentLength: this.segmentLength,
      trackLength,
      checkpoints,
      cars,
      findSegment: (z) => {
        const count = this.segments.length;
        const rawIndex = Math.floor(z / this.segmentLength);
        const wrappedIndex = ((rawIndex % count) + count) % count;
        return this.segments[wrappedIndex];
      },
    };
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

  _populateRivals(count) {
    const cars = [];
    const total = this.segments.length;
    const { RIVALS } = SPRITE_GROUPS;

    for (let i = 0; i < count; i++) {
      // Espalha rivais evitando os primeiros 25 segmentos para largada limpa
      const segIndex = 25 + Math.floor(((total - 40) / count) * i) + randomInt(-4, 4);
      const clampedSeg = Math.max(20, Math.min(total - 10, segIndex));
      const z = clampedSeg * this.segmentLength;
      const sprite = randomChoice(RIVALS);
      const offset = randomChoice([-0.68, 0, 0.68]) + (Math.random() * 0.14 - 0.07);
      const speed = MAX_SPEED * (sprite.speedFactor + Math.random() * 0.12);

      const car = {
        id: i + 1,
        offset,
        z,
        percent: 0,
        sprite,
        speed,
      };

      this.segments[clampedSeg].cars.push(car);
      cars.push(car);
    }

    return cars;
  }
}
