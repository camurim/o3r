import { CAMERA_DEPTH, GAME_CONFIG, PLAYER_Z } from '../config/constants.js';
import { getWheelOffsets, SPRITE_BASE_SCALE } from '../config/sprites.js';
import { PALETTE, ROAD_COLORS } from '../config/theme.js';
import { exponentialFog, lerp, percentRemaining, project } from '../engine/math.js';
import { SceneryRenderer } from './SceneryRenderer.js';

const TREAD_SCROLL_SPEED = 9.5; // Ciclos de ranhura por segundo em velocidade máxima
const MAX_TIRE_PARTICLES = 64;

/**
 * Pseudo-3D road segment renderer + scenery/rivals painter's pass + player vehicle.
 * Implements segment projection, hill clipping (maxy), rumble strips,
 * dashed lanes, exponential horizon fog, and back-to-front object rendering.
 */
export class RoadRenderer {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.dustTimer = 0;
    this.wheelScrollOffset = 0;
    this.tireParticles = [];
    this.pickupParticles = [];
    this.nitroParticles = [];
    this._lastFuelBurst = 0;
    this._particleEmitCarry = 0;
    this._lastRenderTime = performance.now();
    this.sceneryRenderer = new SceneryRenderer();
  }

  resetEffects() {
    this.tireParticles.length = 0;
    this.pickupParticles.length = 0;
    this.nitroParticles.length = 0;
    this._lastFuelBurst = 0;
  }

  render(
    ctx,
    track,
    player,
    background,
    vehicleBundle = null,
    sceneryBundle = null,
    characterVehicles = null,
  ) {
    const { width, height } = this;
    const { ROAD_WIDTH, CAMERA_HEIGHT, DRAW_DISTANCE, FOG_DENSITY, LANES } = GAME_CONFIG;

    const baseSegment = track.findSegment(player.position);
    const basePercent = percentRemaining(player.position, track.segmentLength);

    const playerSegment = track.findSegment(player.position + PLAYER_Z);
    const playerPercent = percentRemaining(player.position + PLAYER_Z, track.segmentLength);
    const playerY = lerp(playerSegment.p1.world.y, playerSegment.p2.world.y, playerPercent);

    // Tremor sutil de câmera durante colisão
    const shakeX = player.crashTimer > 0 ? (Math.random() - 0.5) * 14 * (player.crashTimer / 0.45) : 0;
    const shakeY = player.crashTimer > 0 ? (Math.random() - 0.5) * 10 * (player.crashTimer / 0.45) : 0;

    ctx.save();
    ctx.clearRect(0, 0, width, height);
    if (shakeX || shakeY) {
      ctx.translate(shakeX, shakeY);
    }

    // 1. Render multi-layer sunset parallax background
    background.render(ctx, player, playerY);

    // 2. Project and draw road segments from near to far with hill clipping
    let maxY = height;
    let x = 0;
    let dx = -(baseSegment.curve * basePercent);

    const segmentCount = track.segments.length;
    // Zoom sutil de FOV durante o Nitro (abre levemente a perspectiva para sensação de velocidade)
    const effectiveDepth = CAMERA_DEPTH * (1 - (player.nitroBlend || 0) * 0.14);

    for (let n = 0; n < DRAW_DISTANCE; n++) {
      const segment = track.segments[(baseSegment.index + n) % segmentCount];
      segment.looped = segment.index < baseSegment.index;
      segment.fog = exponentialFog(n / DRAW_DISTANCE, FOG_DENSITY);
      segment.clip = maxY;

      const cameraZ = player.position - (segment.looped ? track.trackLength : 0);

      project(
        segment.p1,
        player.x * ROAD_WIDTH - x,
        playerY + CAMERA_HEIGHT,
        cameraZ,
        effectiveDepth,
        width,
        height,
        ROAD_WIDTH,
      );
      project(
        segment.p2,
        player.x * ROAD_WIDTH - x - dx,
        playerY + CAMERA_HEIGHT,
        cameraZ,
        effectiveDepth,
        width,
        height,
        ROAD_WIDTH,
      );

      x += dx;
      dx += segment.curve;

      if (
        segment.p1.camera.z <= effectiveDepth || // Behind camera
        segment.p2.screen.y >= segment.p1.screen.y || // Back-face cull
        segment.p2.screen.y >= maxY // Clipped behind a closer hill
      ) {
        continue;
      }

      this.drawSegment(
        ctx,
        width,
        LANES,
        segment.p1.screen.x,
        segment.p1.screen.y,
        segment.p1.screen.w,
        segment.p2.screen.x,
        segment.p2.screen.y,
        segment.p2.screen.w,
        segment.fog,
        segment.color,
        track.palette?.fog || ROAD_COLORS.FOG,
      );

      maxY = segment.p1.screen.y;
    }

    // 3. Back-to-front painter's pass: rival cars, billboards, trees & obstacles
    for (let n = DRAW_DISTANCE - 1; n > 0; n--) {
      const segment = track.segments[(baseSegment.index + n) % segmentCount];

      // Carros rivais na pista (usa a spritesheet 3x2 real quando o rival é um personagem selecionável)
      for (let i = 0; i < segment.cars.length; i++) {
        const car = segment.cars[i];
        const spriteScale = lerp(segment.p1.screen.scale, segment.p2.screen.scale, car.percent);
        const spriteX =
          lerp(segment.p1.screen.x, segment.p2.screen.x, car.percent) +
          (spriteScale * car.offset * ROAD_WIDTH * width) / 2;
        const spriteY = lerp(segment.p1.screen.y, segment.p2.screen.y, car.percent);

        const rivalBundle =
          car.characterId && characterVehicles ? characterVehicles.get(car.characterId) : null;

        if (rivalBundle && rivalBundle.loaded) {
          this._drawCharacterRival(
            ctx,
            width,
            ROAD_WIDTH,
            rivalBundle,
            segment.curve,
            spriteScale,
            spriteX,
            spriteY,
            segment.clip,
          );
        } else {
          this.sceneryRenderer.drawSprite(
            ctx,
            width,
            ROAD_WIDTH,
            car.sprite,
            spriteScale,
            spriteX,
            spriteY,
            -0.5,
            -1,
            segment.clip,
            sceneryBundle,
          );
        }
      }

      // Galões de combustível coletáveis na pista
      if (segment.pickups?.length) {
        for (let i = 0; i < segment.pickups.length; i++) {
          const pickup = segment.pickups[i];
          if (pickup.collected) continue;
          const spriteScale = segment.p1.screen.scale;
          const spriteX = segment.p1.screen.x + (spriteScale * pickup.offset * ROAD_WIDTH * width) / 2;
          const spriteY = segment.p1.screen.y;

          this.sceneryRenderer.drawSprite(
            ctx,
            width,
            ROAD_WIDTH,
            pickup.source,
            spriteScale,
            spriteX,
            spriteY,
            -0.5,
            -1,
            segment.clip,
            sceneryBundle,
          );
        }
      }

      // Placas, árvores e obstáculos de acostamento
      for (let i = 0; i < segment.sprites.length; i++) {
        const sprite = segment.sprites[i];
        const spriteScale = segment.p1.screen.scale;
        const spriteX = segment.p1.screen.x + (spriteScale * sprite.offset * ROAD_WIDTH * width) / 2;
        const spriteY = segment.p1.screen.y;

        this.sceneryRenderer.drawSprite(
          ctx,
          width,
          ROAD_WIDTH,
          sprite.source,
          spriteScale,
          spriteX,
          spriteY,
          sprite.offset < 0 ? -1 : 0,
          -1,
          segment.clip,
          sceneryBundle,
        );
      }
    }

    // 4. Draw player vehicle sprite (or procedural fallback if sprites are unavailable)
    const now = performance.now();
    const renderDt = Math.min(0.05, Math.max(0, (now - this._lastRenderTime) / 1000));
    this._lastRenderTime = now;

    const hillSlope = playerSegment.p2.world.y - playerSegment.p1.world.y;
    this.drawPlayer(ctx, player, hillSlope, vehicleBundle, renderDt);
    this._updateAndDrawNitroEffects(ctx, player, renderDt);
    this._updateAndDrawPickupParticles(ctx, player, renderDt);

    ctx.restore();
  }

  /**
   * Renderiza um personagem selecionável atuando como rival na pista usando sua
   * spritesheet 3x2 (acompanhando a curvatura do segmento e o recorte de colinas).
   */
  _drawCharacterRival(ctx, width, roadWidth, rivalBundle, segmentCurve, scale, destX, destY, clipY) {
    const turnState = segmentCurve <= -2 ? 'left' : segmentCurve >= 2 ? 'right' : 'straight';
    const frame = rivalBundle.getFrameRect(turnState, false);
    if (!frame || !frame.image) return;

    const refSize = 96;
    const destW = refSize * scale * (width / 2) * (SPRITE_BASE_SCALE * roadWidth);
    const destH = destW * (frame.sh / frame.sw);
    if (destW < 3 || destH < 3) return;

    const bottomTrim = destH * (frame.bottomPadRatio || 0);
    const x = destX - destW * 0.5;
    const y = destY - destH + bottomTrim;

    const clipH = clipY ? Math.max(0, y + destH - clipY) : 0;
    if (clipH >= destH) return;

    const visibleH = destH - clipH;
    const visibleSrcH = frame.sh * (visibleH / destH);

    // Sombra de contato discreta sob o rival
    if (clipH < bottomTrim + 6 && destW > 18) {
      ctx.fillStyle = 'rgba(10, 4, 24, 0.45)';
      ctx.beginPath();
      ctx.ellipse(destX, destY - 1, destW * 0.36, Math.max(2, destH * 0.035), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.drawImage(
      frame.image,
      frame.sx,
      frame.sy,
      frame.sw,
      visibleSrcH,
      x,
      y,
      destW,
      visibleH,
    );
  }

  drawPolygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.lineTo(x4, y4);
    ctx.closePath();
    ctx.fill();
  }

  rumbleWidth(projectedRoadWidth, lanes) {
    return projectedRoadWidth / Math.max(6, 2 * lanes);
  }

  laneMarkerWidth(projectedRoadWidth, lanes) {
    return projectedRoadWidth / Math.max(32, 8 * lanes);
  }

  drawFog(ctx, x, y, width, height, fog, fogColor = ROAD_COLORS.FOG) {
    if (fog < 1) {
      ctx.globalAlpha = 1 - fog;
      ctx.fillStyle = fogColor;
      ctx.fillRect(x, y, width, height);
      ctx.globalAlpha = 1;
    }
  }

  drawSegment(ctx, width, lanes, x1, y1, w1, x2, y2, w2, fog, color, fogColor = ROAD_COLORS.FOG) {
    const r1 = this.rumbleWidth(w1, lanes);
    const r2 = this.rumbleWidth(w2, lanes);
    const l1 = this.laneMarkerWidth(w1, lanes);
    const l2 = this.laneMarkerWidth(w2, lanes);

    // Grass / terrain strip
    ctx.fillStyle = color.grass;
    ctx.fillRect(0, y2, width, y1 - y2 + 1);

    // Left & right rumble strips (zebras)
    this.drawPolygon(ctx, x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, color.rumble);
    this.drawPolygon(ctx, x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, color.rumble);

    // Main asphalt
    this.drawPolygon(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, color.road);

    // Dashed lane markers
    if (color.lane) {
      const lanew1 = (w1 * 2) / lanes;
      const lanew2 = (w2 * 2) / lanes;
      let lanex1 = x1 - w1 + lanew1;
      let lanex2 = x2 - w2 + lanew2;

      for (let lane = 1; lane < lanes; lane++, lanex1 += lanew1, lanex2 += lanew2) {
        this.drawPolygon(
          ctx,
          lanex1 - l1 / 2,
          y1,
          lanex1 + l1 / 2,
          y1,
          lanex2 + l2 / 2,
          y2,
          lanex2 - l2 / 2,
          y2,
          color.lane,
        );
      }
    }

    // Horizon exponential fog overlay
    this.drawFog(ctx, 0, y2, width, y1 - y2 + 1, fog, fogColor);
  }

  /**
   * Renderiza o veículo do jogador (Fiat Uno Mean Machine) a partir da spritesheet 3x2,
   * inspirado em Render.player de road_racing/common.js, com suporte a:
   * - 3 estados de direção (left, straight, right)
   * - Visão frontal ou olhando para trás (lookingBack / quebra da quarta parede)
   * - Trepidação (bounce) proporcional à velocidade, intensificada fora da pista
   * - Sombra de contato fixa no asfalto (independente do bounce)
   * - Ilusão de rotação nos pneus via ranhuras procedurais (tread scroll)
   * - Partículas leves de asfalto/poeira saindo da base dos pneus traseiros
   */
  drawPlayer(ctx, player, hillSlope, vehicleBundle, dt = GAME_CONFIG.STEP) {
    const frame = vehicleBundle
      ? vehicleBundle.getFrameRect(player.turnState, player.isLookingBack)
      : null;

    if (!frame) {
      this.drawFallbackPlayerCar(ctx, player, hillSlope);
      return;
    }

    const { width, height } = this;
    const resolution = height / 480;
    const speedPct = player.speedPercent;
    const revPct = player.revLevel || 0;
    const vibrationPct = Math.max(speedPct, revPct * 0.65);

    // Atualiza acumulador de rolagem das ranhuras proporcional à velocidade
    this.wheelScrollOffset = (this.wheelScrollOffset + speedPct * dt * TREAD_SCROLL_SPEED) % 1;

    // Bounce inspirado em Render.player (road_racing/common.js), também ativo ao acelerar em ponto morto
    const bounceStrength = player.isOffRoad ? 5.0 : revPct > 0.05 && speedPct < 0.01 ? 2.4 : 1.5;
    const randomSign = Math.random() < 0.5 ? -1 : 1;
    const bounceY =
      vibrationPct > 0.01 ? bounceStrength * Math.random() * vibrationPct * resolution * randomSign : 0;
    const offRoadShakeX =
      player.isOffRoad && speedPct > 0.05
        ? 2.8 * Math.random() * speedPct * resolution * (Math.random() < 0.5 ? -1 : 1)
        : 0;

    // Ajuste sutil de altura em subidas/descidas e deslocamento lateral ao virar
    const uphillOffset = hillSlope > 12 ? -6 : hillSlope < -12 ? 4 : 0;
    const steerShiftX = player.tiltAngle * 14;

    // Escala proporcional à largura da tela (proporção arcade clássica para boa visibilidade da pista)
    const destW = Math.round(width * 0.27);
    const destH = Math.round(destW * (frame.sh / frame.sw));
    const bottomTrimPx = Math.round(destH * (frame.bottomPadRatio || 0));

    // Posição firme no asfalto (sem bounce) para a sombra de contato e emissão de partículas
    const groundCenterX = width / 2 + steerShiftX;
    const groundY = height - 14 + uphillOffset;

    // Posição do sprite (com bounce e trepidação off-road)
    const centerX = groundCenterX + offRoadShakeX;
    const bottomY = groundY + bounceY;
    const destX = Math.round(centerX - destW / 2);
    // Compensa a margem transparente abaixo dos pneus para assentar o carro na pista
    const destY = Math.round(bottomY - destH + bottomTrimPx);

    const wheels = getWheelOffsets(vehicleBundle.characterId, player.turnState);

    ctx.save();

    // 1. Sombra de contato fixa e suave no asfalto (não acompanha o bounce do sprite)
    this._drawContactShadow(ctx, groundCenterX, groundY - 3, destW);

    // 2. Atualiza e renderiza partículas de asfalto/poeira saindo da base dos pneus traseiros
    this._updateAndDrawTireParticles(ctx, dt, player, wheels, destX, destY, destW, destH, groundY);

    // 3. Recorte dinâmico do frame [row, col] na spritesheet 3x2
    ctx.drawImage(frame.image, frame.sx, frame.sy, frame.sw, frame.sh, destX, destY, destW, destH);

    // 4. Ranhuras procedurais nos pneus (Tread Scroll) recortadas na área de cada pneu
    if (speedPct > 0.005) {
      this._drawTireTreadScroll(ctx, wheels, destX, destY, destW, destH, speedPct);
    }

    // Glow sutil de luz de freio quando o jogador freia
    if (player.isBraking) {
      const glowRadius = Math.round(destW * 0.085);
      const glowY = bottomY - destH * 0.24;
      const glowOffsetX = destW * 0.3;

      ctx.globalCompositeOperation = 'screen';
      for (const side of [-1, 1]) {
        const gx = centerX + side * glowOffsetX;
        const brakeGlow = ctx.createRadialGradient(gx, glowY, 2, gx, glowY, glowRadius);
        brakeGlow.addColorStop(0, 'rgba(255, 45, 70, 0.65)');
        brakeGlow.addColorStop(1, 'rgba(255, 45, 70, 0)');
        ctx.fillStyle = brakeGlow;
        ctx.fillRect(gx - glowRadius, glowY - glowRadius, glowRadius * 2, glowRadius * 2);
      }
    }

    ctx.restore();
  }

  /**
   * Sombra oval escura e suave ancorada no asfalto (firme durante o bounce).
   */
  _drawContactShadow(ctx, cx, cy, destW) {
    const rx = destW * 0.42;
    const ry = 16;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);

    const grad = ctx.createRadialGradient(0, 0, rx * 0.18, 0, 0, rx);
    grad.addColorStop(0, 'rgba(8, 3, 20, 0.68)');
    grad.addColorStop(0.65, 'rgba(8, 3, 20, 0.42)');
    grad.addColorStop(1, 'rgba(8, 3, 20, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * Desenha 3 linhas horizontais semitransparentes rolando de cima para baixo
   * dentro da área recortada (ctx.clip) de cada pneu traseiro.
   */
  _drawTireTreadScroll(ctx, wheels, destX, destY, destW, destH, speedPct) {
    const treadBands = 3;
    const motionAlpha = Math.min(1, 0.45 + speedPct * 0.55);

    for (let i = 0; i < wheels.length; i++) {
      const wheel = wheels[i];
      const wx = destX + wheel.x * destW;
      const wy = destY + wheel.y * destH;
      const ww = wheel.w * destW;
      const wh = wheel.h * destH;

      const spacing = wh / treadBands;
      const scrollPx = this.wheelScrollOffset * spacing;
      const darkLineH = Math.max(2, Math.round(wh * 0.095));
      const lightLineH = Math.max(1.5, Math.round(wh * 0.055));

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(wx, wy, ww, wh, Math.max(2, ww * 0.14));
      ctx.clip();

      for (let b = -1; b <= treadBands; b++) {
        const lineY = wy + b * spacing + scrollPx;

        // Sulco escuro da borracha
        ctx.fillStyle = `rgba(0, 0, 0, ${(0.3 * motionAlpha).toFixed(3)})`;
        ctx.fillRect(wx, lineY, ww, darkLineH);

        // Reflexo sutil na borda da ranhura
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.1 * motionAlpha).toFixed(3)})`;
        ctx.fillRect(wx, lineY + darkLineH, ww, lightLineH);
      }

      ctx.restore();
    }
  }

  /**
   * Sistema leve de partículas (poeira/fumaça cinza claro no asfalto, tons quentes
   * fora da pista) saindo da base dos pneus traseiros.
   */
  _updateAndDrawTireParticles(ctx, dt, player, wheels, destX, destY, destW, destH, groundY) {
    const speedPct = player.speedPercent;
    const revPct = player.revLevel || 0;
    const isRevving = revPct > 0.15 && speedPct < 0.02;
    const isTurning = player.turnState !== 'straight';

    // Emite novas partículas proporcionalmente à velocidade (ou ao acelerar em ponto morto no grid)
    if ((speedPct > 0.08 || isRevving) && wheels.length > 0) {
      let emitRate = isRevving ? revPct * 26 : speedPct * 22; // partículas/seg em reta no asfalto
      if (isTurning) emitRate *= 1.85;
      if (player.isOffRoad) emitRate *= 2.4;

      this._particleEmitCarry += emitRate * dt;
      const toSpawn = Math.floor(this._particleEmitCarry);
      this._particleEmitCarry -= toSpawn;

      const intensity = isRevving ? revPct : speedPct;

      for (let n = 0; n < toSpawn; n++) {
        if (this.tireParticles.length >= MAX_TIRE_PARTICLES) {
          this.tireParticles.shift();
        }

        const wheel = wheels[n % wheels.length];
        const baseX = destX + (wheel.x + wheel.w * 0.5) * destW + (Math.random() - 0.5) * (wheel.w * destW * 0.7);
        const baseY = Math.min(groundY - 2, destY + (wheel.y + wheel.h) * destH);
        const turnDrift = isRevving ? 0 : -player.tiltAngle * (45 + speedPct * 70);
        const maxLife = player.isOffRoad ? 0.36 + Math.random() * 0.22 : 0.24 + Math.random() * 0.16;

        this.tireParticles.push({
          x: baseX,
          y: baseY,
          vx: turnDrift + (Math.random() - 0.5) * 44,
          vy: (isRevving ? 6 : 14) + intensity * 26 + Math.random() * 14,
          w: (player.isOffRoad ? 10 : 7) + Math.random() * 8 * intensity,
          h: (player.isOffRoad ? 5 : 3) + Math.random() * 3,
          grow: player.isOffRoad ? 24 : 16,
          life: maxLife,
          maxLife,
          offRoad: player.isOffRoad,
          baseAlpha: player.isOffRoad ? 0.48 : isRevving ? 0.34 : isTurning ? 0.34 : 0.24,
        });
      }
    }

    // Atualiza e desenha partículas ativas
    for (let i = this.tireParticles.length - 1; i >= 0; i--) {
      const p = this.tireParticles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.tireParticles.splice(i, 1);
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.w += p.grow * dt;
      p.h += p.grow * 0.45 * dt;

      const t = p.life / p.maxLife;
      const alpha = p.baseAlpha * t;

      ctx.fillStyle = p.offRoad
        ? `rgba(255, 168, 76, ${alpha.toFixed(3)})`
        : `rgba(210, 215, 226, ${alpha.toFixed(3)})`;

      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.w * 0.5, p.h * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * Fallback vetorial caso os sprites em public/cars/ ainda não tenham carregado ou estejam ausentes.
   */
  drawFallbackPlayerCar(ctx, player, hillSlope) {
    const { width, height } = this;
    const speedPct = player.speedPercent;
    const bounceAmp = player.isOffRoad ? 4.5 : 1.8;
    const bounce = speedPct > 0.02 ? (Math.sin(performance.now() * 0.05) * bounceAmp * speedPct) : 0;
    const uphillOffset = hillSlope > 12 ? -6 : hillSlope < -12 ? 4 : 0;

    const cx = width / 2;
    const baseY = height - 42 + bounce + uphillOffset;
    const steerTilt = player.steer * 0.065;
    const steerShift = player.steer * 14;

    ctx.save();
    ctx.translate(cx + steerShift, baseY);
    ctx.rotate(steerTilt);

    // Contact shadow
    ctx.fillStyle = 'rgba(10, 4, 24, 0.65)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 108, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Off-road dust puffs
    if (player.isOffRoad && speedPct > 0.15) {
      this.dustTimer += 1;
      ctx.fillStyle = 'rgba(255, 158, 44, 0.45)';
      for (let i = -1; i <= 1; i += 2) {
        const jitter = Math.sin(this.dustTimer * 0.6 + i) * 6;
        ctx.beginPath();
        ctx.arc(i * 78, 2 + jitter * 0.5, 14 + speedPct * 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Rear wide tires
    ctx.fillStyle = '#0E0A18';
    this._roundRect(ctx, -96, -34, 34, 42, 6);
    this._roundRect(ctx, 62, -34, 34, 42, 6);

    // Lower diffuser / bumper
    ctx.fillStyle = '#1A112E';
    this._roundRect(ctx, -84, -36, 168, 34, 8);

    // Dual exhaust pipes + Electric Cyan turbo glow at high speed
    ctx.fillStyle = '#4B3E68';
    ctx.fillRect(-52, -14, 18, 10);
    ctx.fillRect(34, -14, 18, 10);
    if (speedPct > 0.65 && !player.isBraking) {
      ctx.fillStyle = PALETTE.ELECTRIC_CYAN;
      const flame = 6 + Math.random() * 10 * speedPct;
      ctx.fillRect(-49, -12, 12, flame);
      ctx.fillRect(37, -12, 12, flame);
    }

    // Main retro chassis (Arcade Red + Sunset Gold stripe)
    const bodyGrad = ctx.createLinearGradient(0, -82, 0, -24);
    bodyGrad.addColorStop(0, '#FF4757');
    bodyGrad.addColorStop(0.5, PALETTE.ARCADE_RED);
    bodyGrad.addColorStop(1, '#8F1624');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(-88, -26);
    ctx.lineTo(-76, -64);
    ctx.lineTo(76, -64);
    ctx.lineTo(88, -26);
    ctx.closePath();
    ctx.fill();

    // Racing center stripe (Sunset Gold)
    ctx.fillStyle = PALETTE.SUNSET_GOLD;
    ctx.fillRect(-10, -64, 20, 38);

    // Cabin / cockpit silhouette + Wacky driver helmet
    ctx.fillStyle = '#1E1436';
    ctx.beginPath();
    ctx.moveTo(-54, -64);
    ctx.lineTo(-40, -96);
    ctx.lineTo(40, -96);
    ctx.lineTo(54, -64);
    ctx.closePath();
    ctx.fill();

    // Rear windshield neon reflection
    const glassGrad = ctx.createLinearGradient(0, -94, 0, -66);
    glassGrad.addColorStop(0, PALETTE.ELECTRIC_CYAN);
    glassGrad.addColorStop(1, '#2B1B4E');
    ctx.fillStyle = glassGrad;
    ctx.beginPath();
    ctx.moveTo(-44, -68);
    ctx.lineTo(-34, -90);
    ctx.lineTo(34, -90);
    ctx.lineTo(44, -68);
    ctx.closePath();
    ctx.fill();

    // Iconic rear wing / spoiler
    ctx.fillStyle = PALETTE.TWILIGHT_PURPLE;
    ctx.fillRect(-82, -78, 164, 10);
    ctx.fillStyle = PALETTE.RETRO_MAGENTA;
    ctx.fillRect(-84, -81, 168, 4);

    // Tail lights / glowing brake lights
    const tailColor = player.isBraking ? '#FF3B4E' : '#9E1B2A';
    ctx.fillStyle = tailColor;
    if (player.isBraking) {
      ctx.shadowColor = PALETTE.ARCADE_RED;
      ctx.shadowBlur = 18;
    }
    this._roundRect(ctx, -78, -52, 34, 13, 3);
    this._roundRect(ctx, 44, -52, 34, 13, 3);
    ctx.shadowBlur = 0;

    // License plate: "O3R"
    ctx.fillStyle = PALETTE.SUNSET_GOLD;
    this._roundRect(ctx, -22, -48, 44, 18, 3);
    ctx.fillStyle = PALETTE.DEEP_NIGHT;
    ctx.font = '700 12px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('O3R', 0, -39);

    ctx.restore();
  }

  _updateAndDrawNitroEffects(ctx, player, dt) {
    const blend = player.nitroBlend || 0;
    const { width, height } = this;

    // 1. Linhas de velocidade laterais em Electric Cyan (#00D4FF) e Retro Magenta (#FF2E88)
    if (blend > 0.04) {
      const now = performance.now();
      const cx = width * 0.5;
      const cy = height * 0.48;
      const lineCount = 16;

      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < lineCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const phase = ((now * 0.0045 + i * 0.37) % 1);
        const angleSpread = ((Math.floor(i / 2) / (lineCount / 2)) - 0.5) * 0.92;
        const dirX = side * Math.cos(angleSpread);
        const dirY = Math.sin(angleSpread);

        const r1 = width * (0.28 + phase * 0.24);
        const r2 = r1 + width * (0.09 + blend * 0.14);

        ctx.strokeStyle = i % 3 === 0 ? PALETTE.RETRO_MAGENTA : PALETTE.ELECTRIC_CYAN;
        ctx.globalAlpha = blend * (0.35 + 0.45 * (1 - phase));
        ctx.lineWidth = 2 + blend * 2.5;
        ctx.beginPath();
        ctx.moveTo(cx + dirX * r1, cy + dirY * r1);
        ctx.lineTo(cx + dirX * r2, cy + dirY * r2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Chamas e partículas neon saindo do escapamento traseiro durante o Nitro
    if (player.nitroActive) {
      const carCenterX = width * 0.5 + player.tiltAngle * 14;
      const exhaustY = height - 46;

      // Emite faíscas/chamas do escapamento (esquerdo/direito)
      for (let i = 0; i < 3; i++) {
        const pipeOffset = i % 2 === 0 ? -52 : 52;
        this.nitroParticles.push({
          x: carCenterX + pipeOffset + (Math.random() - 0.5) * 14,
          y: exhaustY + (Math.random() - 0.5) * 8,
          vx: (Math.random() - 0.5) * 55 - player.tiltAngle * 40,
          vy: 90 + Math.random() * 140,
          life: 0,
          maxLife: 0.16 + Math.random() * 0.14,
          size: 7 + Math.random() * 9,
          color:
            i === 0
              ? PALETTE.ELECTRIC_CYAN
              : i === 1
                ? PALETTE.RETRO_MAGENTA
                : PALETTE.SUNSET_GOLD,
        });
      }

      // Núcleo brilhante de chama nos dois escapamentos
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (const pipeOffset of [-52, 52]) {
        const fx = carCenterX + pipeOffset;
        const flameLen = 18 + Math.random() * 18;
        const grad = ctx.createRadialGradient(fx, exhaustY + 4, 2, fx, exhaustY + flameLen * 0.6, flameLen);
        grad.addColorStop(0, '#FFFFFF');
        grad.addColorStop(0.35, PALETTE.ELECTRIC_CYAN);
        grad.addColorStop(0.75, PALETTE.RETRO_MAGENTA);
        grad.addColorStop(1, 'rgba(255, 46, 136, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(fx, exhaustY + flameLen * 0.45, 14, flameLen, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (this.nitroParticles.length === 0) return;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = this.nitroParticles.length - 1; i >= 0; i--) {
      const p = this.nitroParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.nitroParticles.splice(i, 1);
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const alpha = 1 - p.life / p.maxLife;
      ctx.globalAlpha = alpha * 0.9;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _updateAndDrawPickupParticles(ctx, player, dt) {
    if (player.fuelPickupBurst !== this._lastFuelBurst) {
      this._lastFuelBurst = player.fuelPickupBurst;
      if (player.fuelPickupBurst > 0) {
        const cx = this.width / 2 + player.tiltAngle * 14;
        const cy = this.height - 96;
        for (let i = 0; i < 20; i++) {
          const angle = -Math.PI + Math.random() * Math.PI;
          const speed = 110 + Math.random() * 210;
          this.pickupParticles.push({
            x: cx + (Math.random() - 0.5) * 140,
            y: cy + (Math.random() - 0.5) * 40,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 40,
            life: 0,
            maxLife: 0.45 + Math.random() * 0.35,
            size: 4 + Math.random() * 5,
            color: i % 2 === 0 ? PALETTE.SUNSET_GOLD : '#39FF88',
          });
        }
      }
    }

    if (this.pickupParticles.length === 0) return;

    ctx.save();
    for (let i = this.pickupParticles.length - 1; i >= 0; i--) {
      const p = this.pickupParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.pickupParticles.splice(i, 1);
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;

      const alpha = 1 - p.life / p.maxLife;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * alpha), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }
}
