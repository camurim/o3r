import { getCharacterVisualProfile, VEHICLE_TYPES } from '../config/characters.js';
import { GAME_CONFIG, MAX_SPEED, PLAYER_Z } from '../config/constants.js';
import { PLAYER_REACTION_ID } from '../config/reactions.js';
import { SPRITE_BASE_SCALE } from '../config/sprites.js';
import { PALETTE, ROAD_COLORS } from '../config/theme.js';
import { exponentialFog, lerp, percentRemaining, project, wrap } from '../engine/math.js';
import { SceneryRenderer } from './SceneryRenderer.js';
import {
  computeVehicleElevation,
  createVehicleEffectsState,
  renderVehicleEffects,
  resetVehicleEffectsState,
} from './vehicleEffects.js';

/**
 * Pseudo-3D road segment renderer + scenery/rivals/remote-players painter's pass + player vehicle.
 * Supports single-screen (1P) and arbitrary clipped viewports (2P horizontal split-screen).
 */
export class RoadRenderer {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.dustTimer = 0;
    this._playerFxStates = new Map();
    this.sceneryRenderer = new SceneryRenderer();
  }

  _getPlayerFxState(playerId = 'p1') {
    let fx = this._playerFxStates.get(playerId);
    if (!fx) {
      fx = {
        effectsState: createVehicleEffectsState(),
        pickupParticles: [],
        nitroParticles: [],
        lastFuelBurst: 0,
        lastRenderTime: performance.now(),
      };
      this._playerFxStates.set(playerId, fx);
    }
    return fx;
  }

  resetEffects() {
    for (const fx of this._playerFxStates.values()) {
      resetVehicleEffectsState(fx.effectsState);
      fx.pickupParticles.length = 0;
      fx.nitroParticles.length = 0;
      fx.lastFuelBurst = 0;
    }
  }

  /**
   * Wrapper de compatibilidade para 1 Jogador (ocupa o canvas inteiro).
   */
  render(
    ctx,
    track,
    player,
    background,
    vehicleBundle = null,
    sceneryBundle = null,
    characterVehicles = null,
    reactionManager = null,
  ) {
    ctx.clearRect(0, 0, this.width, this.height);
    this.renderViewport(
      ctx,
      {
        x: 0,
        y: 0,
        width: this.width,
        height: this.height,
        cameraHeight: GAME_CONFIG.CAMERA_HEIGHT,
        fieldOfView: GAME_CONFIG.FIELD_OF_VIEW,
        spriteScaleFactor: 1,
        isSplitScreen: false,
      },
      player,
      [],
      track.cars || [],
      track,
      {
        background,
        vehicleBundle,
        sceneryBundle,
        characterVehicles,
        reactionManager,
      },
    );
  }

  /**
   * Renderiza uma câmera completa da pista dentro do retângulo `viewport`.
   * Reutilizado tanto em 1P tela cheia quanto em 2P split-screen horizontal.
   */
  renderViewport(ctx, viewport, player, otherPlayers = [], _rivals = [], track, options = {}) {
    const {
      x: vx = 0,
      y: vy = 0,
      width = this.width,
      height = this.height,
      cameraHeight = GAME_CONFIG.CAMERA_HEIGHT,
      fieldOfView = GAME_CONFIG.FIELD_OF_VIEW,
      spriteScaleFactor = 1,
      isSplitScreen = false,
    } = viewport;

    const {
      background,
      vehicleBundle = null,
      sceneryBundle = null,
      characterVehicles = null,
      reactionManager = null,
    } = options;

    const { ROAD_WIDTH, DRAW_DISTANCE, FOG_DENSITY, LANES } = GAME_CONFIG;
    const baseCameraDepth = 1 / Math.tan(((fieldOfView / 2) * Math.PI) / 180);
    const effectiveDepth = baseCameraDepth * (1 - (player.nitroBlend || 0) * 0.14);
    const playerZ = cameraHeight * baseCameraDepth;

    const baseSegment = track.findSegment(player.position);
    const basePercent = percentRemaining(player.position, track.segmentLength);

    const playerSegment = track.findSegment(player.position + playerZ);
    const playerPercent = percentRemaining(player.position + playerZ, track.segmentLength);
    const playerY = lerp(playerSegment.p1.world.y, playerSegment.p2.world.y, playerPercent);

    // Mapeia outros jogadores humanos (P2 na câmera de P1 e vice-versa) por segmento
    const otherPlayersBySeg = new Map();
    if (otherPlayers && otherPlayers.length > 0) {
      for (let i = 0; i < otherPlayers.length; i++) {
        const other = otherPlayers[i];
        if (!other || other === player) continue;
        const otherAbsZ = wrap(other.position, PLAYER_Z, track.trackLength);
        const otherSeg = track.findSegment(otherAbsZ);
        const otherPct = percentRemaining(otherAbsZ, track.segmentLength);
        if (!otherPlayersBySeg.has(otherSeg.index)) {
          otherPlayersBySeg.set(otherSeg.index, []);
        }
        otherPlayersBySeg.get(otherSeg.index).push({ other, percent: otherPct });
      }
    }

    // Tremor sutil de câmera durante colisão
    const shakeX = player.crashTimer > 0 ? (Math.random() - 0.5) * 14 * (player.crashTimer / 0.45) : 0;
    const shakeY = player.crashTimer > 0 ? (Math.random() - 0.5) * 10 * (player.crashTimer / 0.45) : 0;

    ctx.save();
    ctx.beginPath();
    ctx.rect(vx, vy, width, height);
    ctx.clip();
    ctx.translate(vx, vy);

    if (shakeX || shakeY) {
      ctx.translate(shakeX, shakeY);
    }

    // 1. Render multi-layer parallax background scaled to viewport
    if (background) {
      background.render(ctx, player, playerY, width, height);
    }

    // 2. Project and draw road segments from near to far with hill clipping
    let maxY = height;
    let x = 0;
    let dx = -(baseSegment.curve * basePercent);

    const segmentCount = track.segments.length;

    for (let n = 0; n < DRAW_DISTANCE; n++) {
      const segment = track.segments[(baseSegment.index + n) % segmentCount];
      segment.looped = segment.index < baseSegment.index;
      segment.fog = exponentialFog(n / DRAW_DISTANCE, FOG_DENSITY);
      segment.clip = maxY;

      const cameraZ = player.position - (segment.looped ? track.trackLength : 0);

      project(
        segment.p1,
        player.x * ROAD_WIDTH - x,
        playerY + cameraHeight,
        cameraZ,
        effectiveDepth,
        width,
        height,
        ROAD_WIDTH,
      );
      project(
        segment.p2,
        player.x * ROAD_WIDTH - x - dx,
        playerY + cameraHeight,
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

    // 3. Back-to-front painter's pass: rival cars, other human players, pickups, billboards & trees
    for (let n = DRAW_DISTANCE - 1; n > 0; n--) {
      const segment = track.segments[(baseSegment.index + n) % segmentCount];

      // Carros rivais IA na pista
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
            height,
            ROAD_WIDTH,
            rivalBundle,
            car,
            segment.curve,
            spriteScale * spriteScaleFactor,
            spriteX,
            spriteY,
            segment.clip,
            reactionManager,
          );
        } else {
          this.sceneryRenderer.drawSprite(
            ctx,
            width,
            ROAD_WIDTH,
            car.sprite,
            spriteScale * spriteScaleFactor,
            spriteX,
            spriteY,
            -0.5,
            -1,
            segment.clip,
            sceneryBundle,
          );
          if (reactionManager) {
            const rivalW =
              car.sprite.w * spriteScale * spriteScaleFactor * (width / 2) * (SPRITE_BASE_SCALE * ROAD_WIDTH);
            const rivalH =
              car.sprite.h * spriteScale * spriteScaleFactor * (width / 2) * (SPRITE_BASE_SCALE * ROAD_WIDTH);
            const reactionScale = rivalW / Math.max(1, Math.min(width * 0.27, height * 0.48));
            reactionManager.renderReaction(ctx, car.racerId || `rival_${car.id}`, {
              anchorX: spriteX,
              anchorY: spriteY - rivalH,
              scale: reactionScale,
              clipY: segment.clip,
              isHover: false,
            });
          }
        }
      }

      // Visibilidade cruzada: renderiza o outro jogador humano (P1 vê P2 / P2 vê P1)
      const remoteEntries = otherPlayersBySeg.get(segment.index);
      if (remoteEntries && remoteEntries.length > 0) {
        for (let i = 0; i < remoteEntries.length; i++) {
          const { other, percent } = remoteEntries[i];
          const spriteScale = lerp(segment.p1.screen.scale, segment.p2.screen.scale, percent);
          const spriteX =
            lerp(segment.p1.screen.x, segment.p2.screen.x, percent) +
            (spriteScale * other.x * ROAD_WIDTH * width) / 2;
          const spriteY = lerp(segment.p1.screen.y, segment.p2.screen.y, percent);

          const otherBundle = characterVehicles ? characterVehicles.get(other.characterId) : null;
          if (otherBundle && otherBundle.loaded) {
            this._drawRemotePlayer(
              ctx,
              width,
              height,
              ROAD_WIDTH,
              otherBundle,
              other,
              spriteScale * spriteScaleFactor,
              spriteX,
              spriteY,
              segment.clip,
              reactionManager,
            );
          }
        }
      }

      // Galões de combustível coletáveis na pista
      if (segment.pickups?.length) {
        for (let i = 0; i < segment.pickups.length; i++) {
          const pickup = segment.pickups[i];
          if (pickup.collected) continue;
          const spriteScale = segment.p1.screen.scale * spriteScaleFactor;
          const spriteX = segment.p1.screen.x + (segment.p1.screen.scale * pickup.offset * ROAD_WIDTH * width) / 2;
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
        const spriteScale = segment.p1.screen.scale * spriteScaleFactor;
        const spriteX = segment.p1.screen.x + (segment.p1.screen.scale * sprite.offset * ROAD_WIDTH * width) / 2;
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

    // 4. Draw player vehicle sprite + speed/pickup effects for this viewport
    const fx = this._getPlayerFxState(player.id || 'p1');
    const now = performance.now();
    const renderDt = Math.min(0.05, Math.max(0, (now - fx.lastRenderTime) / 1000));
    fx.lastRenderTime = now;

    const resolvedPlayerBundle =
      (characterVehicles && characterVehicles.get(player.characterId)) || vehicleBundle;

    const hillSlope = playerSegment.p2.world.y - playerSegment.p1.world.y;
    this.drawPlayer(
      ctx,
      player,
      hillSlope,
      resolvedPlayerBundle,
      renderDt,
      reactionManager,
      width,
      height,
      fx,
      isSplitScreen,
    );
    this._updateAndDrawNitroEffects(ctx, player, renderDt, width, height, fx);
    this._updateAndDrawPickupParticles(ctx, player, renderDt, width, height, fx);

    ctx.restore();
  }

  /**
   * Renderiza o outro jogador humano visível na pista (ex: P2 na câmera de P1)
   * com seu spritesheet real, efeitos de propulsão e marcador flutuante "P1"/"P2".
   */
  _drawRemotePlayer(
    ctx,
    width,
    height,
    roadWidth,
    otherBundle,
    otherPlayer,
    scale,
    destX,
    destY,
    clipY,
    reactionManager = null,
  ) {
    const turnState = otherPlayer.turnState || 'straight';
    const frame = otherBundle.getFrameRect(turnState, Boolean(otherPlayer.isLookingBack));
    if (!frame || !frame.image) return;

    const refSize = 96;
    const destW = refSize * scale * (width / 2) * (SPRITE_BASE_SCALE * roadWidth);
    const destH = destW * (frame.sh / frame.sw);
    if (destW < 3 || destH < 3) return;

    const characterId = otherPlayer.characterId || otherBundle.characterId;
    const { vehicleType, visualConfig } = getCharacterVisualProfile(characterId);
    const timeSec = performance.now() / 1000;
    const refPlayerW = Math.max(1, Math.min(width * 0.27, height * 0.48));
    const scaleFactor = destW / refPlayerW;

    const elevation = computeVehicleElevation({
      vehicleType,
      visualConfig,
      turnState,
      tiltAngle: otherPlayer.tiltAngle || 0,
      timeSec,
      phaseOffset: (otherPlayer.playerIndex || 0) * 1.9,
      scaleFactor,
    });

    const bottomTrim = destH * (frame.bottomPadRatio || 0);
    const drawCenterX = destX + elevation.swayX;
    const x = drawCenterX - destW * 0.5;
    const y = destY - elevation.liftY - destH + bottomTrim;

    const clipH = clipY ? Math.max(0, y + destH - clipY) : 0;
    if (clipH >= destH) return;

    const visibleH = destH - clipH;
    const visibleSrcH = frame.sh * (visibleH / destH);

    const effectParams = {
      isRival: true,
      characterId,
      turnState,
      visualConfig,
      destX: x,
      destY: y,
      destW,
      destH,
      groundCenterX: destX,
      groundY: destY,
      bobNormalized: elevation.bobNormalized,
      speedPct: otherPlayer.speedPercent || 0,
      nitroActive: Boolean(otherPlayer.nitroActive),
      timeSec,
      clipY,
    };

    renderVehicleEffects(vehicleType, ctx, null, { ...effectParams, phase: 'under' });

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

    renderVehicleEffects(vehicleType, ctx, null, { ...effectParams, phase: 'over' });

    // Marcador flutuante "P1" (Electric Cyan) ou "P2" (Retro Magenta)
    const isP1 = otherPlayer.playerIndex === 0;
    const tagLabel = isP1 ? 'P1' : 'P2';
    const tagColor = isP1 ? PALETTE.ELECTRIC_CYAN : PALETTE.RETRO_MAGENTA;
    this._drawPlayerMarker(ctx, drawCenterX, y - 6 * scaleFactor, tagLabel, tagColor, scaleFactor, clipY);

    if (reactionManager) {
      const entityId = isP1 ? PLAYER_REACTION_ID : otherPlayer.id;
      reactionManager.renderReaction(ctx, entityId, {
        anchorX: drawCenterX,
        anchorY: y - 22 * scaleFactor,
        scale: scaleFactor,
        clipY,
        isHover: vehicleType === VEHICLE_TYPES.HOVER,
      });
    }
  }

  _drawPlayerMarker(ctx, cx, bottomY, label, accentColor, scale, clipY) {
    if (scale < 0.14) return;
    if (clipY && bottomY > clipY) return;

    const s = Math.max(0.45, Math.min(1.15, scale));
    const badgeW = 36 * s;
    const badgeH = 20 * s;
    const pointerH = 6 * s;
    const x = cx - badgeW / 2;
    const y = bottomY - badgeH - pointerH;

    ctx.save();
    if (clipY) {
      ctx.beginPath();
      ctx.rect(0, 0, ctx.canvas.width, clipY);
      ctx.clip();
    }

    ctx.shadowColor = accentColor;
    ctx.shadowBlur = 10 * s;

    ctx.fillStyle = 'rgba(43, 27, 78, 0.92)';
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = Math.max(1.5, 2 * s);
    ctx.beginPath();
    ctx.roundRect(x, y, badgeW, badgeH, 5 * s);
    ctx.fill();
    ctx.stroke();

    // Seta apontando para o carro
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.moveTo(cx - 5 * s, y + badgeH);
    ctx.lineTo(cx, y + badgeH + pointerH);
    ctx.lineTo(cx + 5 * s, y + badgeH);
    ctx.closePath();
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = accentColor;
    ctx.font = `700 ${Math.max(9, Math.round(12 * s))}px "Russo One", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, y + badgeH * 0.54);
    ctx.restore();
  }

  /**
   * Renderiza um personagem selecionável atuando como rival IA na pista usando sua
   * spritesheet 3x2, delegando sombra/turbinas/elevação ao módulo vehicleEffects.
   */
  _drawCharacterRival(
    ctx,
    width,
    height,
    roadWidth,
    rivalBundle,
    car,
    segmentCurve,
    scale,
    destX,
    destY,
    clipY,
    reactionManager = null,
  ) {
    const turnState = segmentCurve <= -2 ? 'left' : segmentCurve >= 2 ? 'right' : 'straight';
    const frame = rivalBundle.getFrameRect(turnState, false);
    if (!frame || !frame.image) return;

    const refSize = 96;
    const destW = refSize * scale * (width / 2) * (SPRITE_BASE_SCALE * roadWidth);
    const destH = destW * (frame.sh / frame.sw);
    if (destW < 3 || destH < 3) return;

    const characterId = car.characterId || rivalBundle.characterId;
    const { vehicleType, visualConfig } = getCharacterVisualProfile(characterId);
    const timeSec = performance.now() / 1000;
    const scaleFactor = destW / Math.max(1, Math.min(width * 0.27, height * 0.48));
    const elevation = computeVehicleElevation({
      vehicleType,
      visualConfig,
      turnState,
      tiltAngle: segmentCurve <= -2 ? -0.6 : segmentCurve >= 2 ? 0.6 : 0,
      timeSec,
      phaseOffset: (car.id || 1) * 1.37,
      scaleFactor,
    });

    const bottomTrim = destH * (frame.bottomPadRatio || 0);
    const drawCenterX = destX + elevation.swayX;
    const x = drawCenterX - destW * 0.5;
    const y = destY - elevation.liftY - destH + bottomTrim;

    const clipH = clipY ? Math.max(0, y + destH - clipY) : 0;
    if (clipH >= destH) return;

    const visibleH = destH - clipH;
    const visibleSrcH = frame.sh * (visibleH / destH);
    const rivalSpeedPct = Math.max(0, Math.min(1, (car.speed || 0) / MAX_SPEED));

    const effectParams = {
      isRival: true,
      characterId,
      turnState,
      visualConfig,
      destX: x,
      destY: y,
      destW,
      destH,
      groundCenterX: destX,
      groundY: destY,
      bobNormalized: elevation.bobNormalized,
      speedPct: rivalSpeedPct,
      nitroActive: false,
      timeSec,
      clipY,
    };

    renderVehicleEffects(vehicleType, ctx, null, { ...effectParams, phase: 'under' });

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

    renderVehicleEffects(vehicleType, ctx, null, { ...effectParams, phase: 'over' });

    if (reactionManager) {
      reactionManager.renderReaction(ctx, car.racerId || characterId, {
        anchorX: drawCenterX,
        anchorY: y,
        scale: scaleFactor,
        clipY,
        isHover: vehicleType === VEHICLE_TYPES.HOVER,
      });
    }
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

    ctx.fillStyle = color.grass;
    ctx.fillRect(0, y2, width, y1 - y2 + 1);

    this.drawPolygon(ctx, x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, color.rumble);
    this.drawPolygon(ctx, x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, color.rumble);
    this.drawPolygon(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, color.road);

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

    this.drawFog(ctx, 0, y2, width, y1 - y2 + 1, fog, fogColor);
  }

  /**
   * Renderiza o veículo do jogador a partir da spritesheet 3x2, delegando
   * elevação, sombra, partículas e efeitos de propulsão ('wheeled' ou 'hover')
   * ao módulo vehicleEffects.js.
   */
  drawPlayer(
    ctx,
    player,
    hillSlope,
    vehicleBundle,
    dt = GAME_CONFIG.STEP,
    reactionManager = null,
    viewWidth = this.width,
    viewHeight = this.height,
    fx = this._getPlayerFxState(player.id || 'p1'),
    isSplitScreen = false,
  ) {
    const frame = vehicleBundle
      ? vehicleBundle.getFrameRect(player.turnState, player.isLookingBack)
      : null;

    if (!frame) {
      this.drawFallbackPlayerCar(ctx, player, hillSlope, viewWidth, viewHeight);
      return;
    }

    const width = viewWidth;
    const height = viewHeight;
    const resolution = height / 480;
    const speedPct = player.speedPercent;
    const revPct = player.revLevel || 0;
    const vibrationPct = Math.max(speedPct, revPct * 0.65);
    const timeSec = performance.now() / 1000;

    const characterId = vehicleBundle.characterId || player.characterId;
    const { vehicleType, visualConfig } = getCharacterVisualProfile(characterId);
    const bounceScale =
      vehicleType === VEHICLE_TYPES.HOVER ? 0.25 : (visualConfig.bounceScale ?? 1.0);

    const bounceStrength = (player.isOffRoad ? 5.0 : revPct > 0.05 && speedPct < 0.01 ? 2.4 : 1.5) * bounceScale;
    const randomSign = Math.random() < 0.5 ? -1 : 1;
    const bounceY =
      vibrationPct > 0.01 ? bounceStrength * Math.random() * vibrationPct * resolution * randomSign : 0;
    const offRoadShakeX =
      player.isOffRoad && speedPct > 0.05
        ? 2.8 * bounceScale * Math.random() * speedPct * resolution * (Math.random() < 0.5 ? -1 : 1)
        : 0;

    const elevation = computeVehicleElevation({
      vehicleType,
      visualConfig,
      turnState: player.turnState,
      tiltAngle: player.tiltAngle,
      timeSec,
      scaleFactor: resolution,
    });

    const uphillOffset = (hillSlope > 12 ? -6 : hillSlope < -12 ? 4 : 0) * (isSplitScreen ? 0.65 : 1);
    const steerShiftX = player.tiltAngle * 14;

    // Calibrado para 1P (346px em 1280x720) e 2P split-screen horizontal (~173px em 1280x360)
    const destW = Math.round(Math.min(width * 0.27, height * 0.48));
    const destH = Math.round(destW * (frame.sh / frame.sw));
    const bottomTrimPx = Math.round(destH * (frame.bottomPadRatio || 0));

    const groundCenterX = width / 2 + steerShiftX;
    const groundY = height - (isSplitScreen ? 8 : 14) + uphillOffset;

    const centerX = groundCenterX + offRoadShakeX + elevation.swayX;
    const bottomY = groundY + bounceY - elevation.liftY;
    const destX = Math.round(centerX - destW / 2);
    const destY = Math.round(bottomY - destH + bottomTrimPx);

    const effectParams = {
      isRival: false,
      characterId,
      turnState: player.turnState,
      visualConfig,
      destX,
      destY,
      destW,
      destH,
      groundCenterX,
      groundY,
      bobNormalized: elevation.bobNormalized,
      speedPct,
      nitroActive: Boolean(player.nitroActive),
      revPct,
      timeSec,
      dt,
      player,
    };

    ctx.save();

    renderVehicleEffects(vehicleType, ctx, fx.effectsState, { ...effectParams, phase: 'under' });
    ctx.drawImage(frame.image, frame.sx, frame.sy, frame.sw, frame.sh, destX, destY, destW, destH);
    renderVehicleEffects(vehicleType, ctx, fx.effectsState, { ...effectParams, phase: 'over' });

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

    if (reactionManager) {
      const reactionEntityId = player.playerIndex === 0 ? PLAYER_REACTION_ID : player.id;
      reactionManager.renderReaction(ctx, reactionEntityId, {
        anchorX: centerX,
        anchorY: destY,
        scale: isSplitScreen ? 0.78 : 1,
        isHover: vehicleType === VEHICLE_TYPES.HOVER,
      });
    }

    ctx.restore();
  }

  /**
   * Fallback vetorial caso os sprites em public/cars/ ainda não tenham carregado.
   */
  drawFallbackPlayerCar(ctx, player, hillSlope, viewWidth = this.width, viewHeight = this.height) {
    const speedPct = player.speedPercent;
    const bounceAmp = player.isOffRoad ? 4.5 : 1.8;
    const bounce = speedPct > 0.02 ? Math.sin(performance.now() * 0.05) * bounceAmp * speedPct : 0;
    const uphillOffset = hillSlope > 12 ? -6 : hillSlope < -12 ? 4 : 0;

    const cx = viewWidth / 2;
    const baseY = viewHeight - 42 + bounce + uphillOffset;
    const steerTilt = player.steer * 0.065;
    const steerShift = player.steer * 14;

    ctx.save();
    ctx.translate(cx + steerShift, baseY);
    ctx.rotate(steerTilt);

    ctx.fillStyle = 'rgba(10, 4, 24, 0.65)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 108, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0E0A18';
    this._roundRect(ctx, -96, -34, 34, 42, 6);
    this._roundRect(ctx, 62, -34, 34, 42, 6);

    ctx.fillStyle = PALETTE.ARCADE_RED;
    this._roundRect(ctx, -84, -64, 168, 40, 8);

    ctx.fillStyle = PALETTE.SUNSET_GOLD;
    this._roundRect(ctx, -22, -48, 44, 18, 3);
    ctx.fillStyle = PALETTE.DEEP_NIGHT;
    ctx.font = '700 12px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('O3R', 0, -39);

    ctx.restore();
  }

  _updateAndDrawNitroEffects(ctx, player, dt, width, height, fx) {
    const blend = player.nitroBlend || 0;
    const nitroParticles = fx.nitroParticles;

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
        const phase = (now * 0.0045 + i * 0.37) % 1;
        const angleSpread = (Math.floor(i / 2) / (lineCount / 2) - 0.5) * 0.92;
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
      const vScale = height / this.height;
      const carCenterX = width * 0.5 + player.tiltAngle * 14;
      const exhaustY = height - Math.round(46 * vScale);
      const pipeSpread = Math.round(52 * vScale);

      for (let i = 0; i < 3; i++) {
        const pipeOffset = i % 2 === 0 ? -pipeSpread : pipeSpread;
        nitroParticles.push({
          x: carCenterX + pipeOffset + (Math.random() - 0.5) * 14 * vScale,
          y: exhaustY + (Math.random() - 0.5) * 8 * vScale,
          vx: (Math.random() - 0.5) * 55 - player.tiltAngle * 40,
          vy: (90 + Math.random() * 140) * vScale,
          life: 0,
          maxLife: 0.16 + Math.random() * 0.14,
          size: (7 + Math.random() * 9) * Math.max(0.6, vScale),
          color:
            i === 0
              ? PALETTE.ELECTRIC_CYAN
              : i === 1
                ? PALETTE.RETRO_MAGENTA
                : PALETTE.SUNSET_GOLD,
        });
      }

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (const pipeOffset of [-pipeSpread, pipeSpread]) {
        const fxX = carCenterX + pipeOffset;
        const flameLen = (18 + Math.random() * 18) * Math.max(0.6, vScale);
        const grad = ctx.createRadialGradient(fxX, exhaustY + 4, 2, fxX, exhaustY + flameLen * 0.6, flameLen);
        grad.addColorStop(0, '#FFFFFF');
        grad.addColorStop(0.35, PALETTE.ELECTRIC_CYAN);
        grad.addColorStop(0.75, PALETTE.RETRO_MAGENTA);
        grad.addColorStop(1, 'rgba(255, 46, 136, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(fxX, exhaustY + flameLen * 0.45, 14 * Math.max(0.6, vScale), flameLen, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (nitroParticles.length === 0) return;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = nitroParticles.length - 1; i >= 0; i--) {
      const p = nitroParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        nitroParticles.splice(i, 1);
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

  _updateAndDrawPickupParticles(ctx, player, dt, width, height, fx) {
    const pickupParticles = fx.pickupParticles;

    if (player.fuelPickupBurst !== fx.lastFuelBurst) {
      fx.lastFuelBurst = player.fuelPickupBurst;
      if (player.fuelPickupBurst > 0) {
        const vScale = height / this.height;
        const cx = width / 2 + player.tiltAngle * 14;
        const cy = height - Math.round(96 * vScale);
        for (let i = 0; i < 20; i++) {
          const angle = -Math.PI + Math.random() * Math.PI;
          const speed = (110 + Math.random() * 210) * Math.max(0.65, vScale);
          pickupParticles.push({
            x: cx + (Math.random() - 0.5) * 140 * Math.max(0.65, vScale),
            y: cy + (Math.random() - 0.5) * 40 * Math.max(0.65, vScale),
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 40 * vScale,
            life: 0,
            maxLife: 0.45 + Math.random() * 0.35,
            size: (4 + Math.random() * 5) * Math.max(0.7, vScale),
            color: i % 2 === 0 ? PALETTE.SUNSET_GOLD : '#39FF88',
          });
        }
      }
    }

    if (pickupParticles.length === 0) return;

    ctx.save();
    for (let i = pickupParticles.length - 1; i >= 0; i--) {
      const p = pickupParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        pickupParticles.splice(i, 1);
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
