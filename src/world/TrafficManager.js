import { GAME_CONFIG, MAX_SPEED, PLAYER_Z } from '../config/constants.js';
import { SPRITE_BASE_SCALE } from '../config/sprites.js';
import { clamp, overlap, percentRemaining, wrap } from '../engine/math.js';

const PLAYER_COLLISION_WIDTH = 80 * SPRITE_BASE_SCALE;

/**
 * TrafficManager — Atualiza carros rivais lentos na pista e desvio simples de faixa,
 * inspirado em updateCars/updateCarOffset de road_racing/index.html.
 */
export class TrafficManager {
  update(dt, track, playersOrPlayer, { frozen = false, demo = false } = {}) {
    const cars = track.cars;
    if (!cars || cars.length === 0) return;

    // Durante o semáforo ('COUNTDOWN'), todos os rivais permanecem parados no grid
    if (frozen) {
      for (let i = 0; i < cars.length; i++) {
        cars[i].speed = 0;
        cars[i].launchElapsed = 0;
      }
      return;
    }

    const playerList = Array.isArray(playersOrPlayer)
      ? playersOrPlayer
      : playersOrPlayer
        ? [playersOrPlayer]
        : [];
    const playerEntries = playerList.map((p) => ({
      player: p,
      segment: track.findSegment(p.position + PLAYER_Z),
    }));

    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      const targetSpeed = car.targetSpeed ?? car.speed;

      if (demo) {
        car.speed = targetSpeed;
      } else {
        // Largada com tempo de reação individual (0.0s a 0.4s) após sinal verde
        car.launchElapsed = (car.launchElapsed || 0) + dt;
        if (car.launchElapsed < (car.reactionDelay || 0)) {
          car.speed = 0;
          continue;
        }
        if (car.speed < targetSpeed) {
          car.speed = Math.min(targetSpeed, car.speed + targetSpeed * 1.45 * dt);
        }
      }

      const oldSegment = track.findSegment(car.z);
      const aggression = car.steerAggression ?? 1.0;

      car.offset = clamp(
        car.offset + this._computeSteerOffset(car, oldSegment, playerEntries, track) * aggression,
        -0.82,
        0.82,
      );
      const stepDist = dt * car.speed;
      car.z = wrap(car.z, stepDist, track.trackLength);
      if (!demo) {
        car.totalDistance = (car.totalDistance || 0) + stepDist;
      }
      car.percent = percentRemaining(car.z, track.segmentLength);

      const newSegment = track.findSegment(car.z);
      if (oldSegment !== newSegment) {
        const idx = oldSegment.cars.indexOf(car);
        if (idx >= 0) oldSegment.cars.splice(idx, 1);
        newSegment.cars.push(car);
      }
    }
  }

  _computeSteerOffset(car, carSegment, playerEntries, track) {
    const segments = track.segments;
    const total = segments.length;
    const lookahead = 18;
    const carW = car.sprite.w * SPRITE_BASE_SCALE;

    // Otimização: só calcula desvio se estiver no campo de visão de pelo menos um jogador
    let nearAnyPlayer = false;
    for (let p = 0; p < playerEntries.length; p++) {
      const distSegments = (carSegment.index - playerEntries[p].segment.index + total) % total;
      if (distSegments <= GAME_CONFIG.DRAW_DISTANCE || distSegments >= total - 30) {
        nearAnyPlayer = true;
        break;
      }
    }
    if (!nearAnyPlayer) return 0;

    for (let i = 1; i < lookahead; i++) {
      const segment = segments[(carSegment.index + i) % total];

      // Desvia de qualquer jogador humano (P1 ou P2) se o rival estiver mais rápido
      for (let p = 0; p < playerEntries.length; p++) {
        const { player, segment: playerSegment } = playerEntries[p];
        if (
          segment === playerSegment &&
          car.speed > player.speed &&
          overlap(player.x, PLAYER_COLLISION_WIDTH, car.offset, carW, 1.2)
        ) {
          const dir = player.x > 0.5 ? -1 : player.x < -0.5 ? 1 : car.offset > player.x ? 1 : -1;
          return (dir * (1 / i) * (car.speed - player.speed)) / MAX_SPEED;
        }
      }

      // Desvia de outros carros rivais mais lentos à frente
      for (let j = 0; j < segment.cars.length; j++) {
        const other = segment.cars[j];
        if (other === car) continue;
        const otherW = other.sprite.w * SPRITE_BASE_SCALE;
        if (car.speed > other.speed && overlap(car.offset, carW, other.offset, otherW, 1.2)) {
          const dir = other.offset > 0.5 ? -1 : other.offset < -0.5 ? 1 : car.offset > other.offset ? 1 : -1;
          return (dir * (1 / i) * (car.speed - other.speed)) / MAX_SPEED;
        }
      }
    }

    // Volta suavemente para a pista se saiu demais para a borda
    if (car.offset < -0.85) return 0.06;
    if (car.offset > 0.85) return -0.06;
    return 0;
  }
}
