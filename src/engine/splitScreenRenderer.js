import { GAME_CONFIG } from '../config/constants.js';
import { PALETTE } from '../config/theme.js';

/**
 * splitScreenRenderer — Módulo dedicado de renderização para 1P ou 2P
 * com tela dividida horizontal estilo Top Gear clássico (@o3r_retro_arcade).
 *
 * Inclui:
 * - getSplitScreenViewports(...)
 * - renderViewport(...)
 * - renderPlayerHUD(ctx, viewport, player, options)
 * - drawSplitDivider(...) & drawSplitProgressBar(...)
 * - renderSplitScreen(...)
 */

/**
 * Calcula os retângulos de viewport calibrados para 1 ou 2 jogadores locais.
 */
export function getSplitScreenViewports(canvasWidth, canvasHeight, playerCount = 1) {
  if (playerCount <= 1) {
    return [
      {
        x: 0,
        y: 0,
        width: canvasWidth,
        height: canvasHeight,
        cameraHeight: GAME_CONFIG.CAMERA_HEIGHT,
        fieldOfView: GAME_CONFIG.FIELD_OF_VIEW,
        spriteScaleFactor: 1,
        isSplitScreen: false,
      },
    ];
  }

  const topHeight = Math.floor(canvasHeight / 2);
  const bottomHeight = Math.ceil(canvasHeight / 2);

  return [
    {
      x: 0,
      y: 0,
      width: canvasWidth,
      height: topHeight,
      cameraHeight: GAME_CONFIG.CAMERA_HEIGHT,
      fieldOfView: 88,
      spriteScaleFactor: 0.56,
      isSplitScreen: true,
    },
    {
      x: 0,
      y: topHeight,
      width: canvasWidth,
      height: bottomHeight,
      cameraHeight: GAME_CONFIG.CAMERA_HEIGHT,
      fieldOfView: 88,
      spriteScaleFactor: 0.56,
      isSplitScreen: true,
    },
  ];
}

/**
 * Função pura de renderização de uma única câmera/viewport da pista.
 */
export function renderViewport(ctx, viewport, player, otherPlayers, rivals, track, options = {}) {
  const { roadRenderer } = options;
  if (!roadRenderer || !player || !track) return;

  roadRenderer.renderViewport(ctx, viewport, player, otherPlayers, rivals, track, options);
}

/**
 * Desenha a HUD compacta de um jogador estritamente dentro da sua metade da tela
 * (retrato estilo Doomguy redimensionado, posição, KM/H, FUEL, NITRO e dica de teclas).
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, y: number, width: number, height: number }} viewport
 * @param {object} player
 * @param {object} [options]
 */
export function renderPlayerHUD(ctx, viewport, player, options = {}) {
  if (!player || !viewport) return;

  const {
    faceBundle = null,
    showControlsHint = false,
    finishGraceTimer = null,
  } = options;

  const isP1 = player.playerIndex === 0;
  const accent = isP1 ? PALETTE.ELECTRIC_CYAN : PALETTE.RETRO_MAGENTA;
  const tag = isP1 ? 'P1' : 'P2';
  const controlsHint = isP1 ? 'P1: WASD + L-SHIFT (NITRO) + Q' : 'P2: SETAS + R-SHIFT (NITRO) + L';

  const { x: vx, y: vy, width: vw, height: vh } = viewport;
  const pad = 12;

  ctx.save();
  ctx.beginPath();
  ctx.rect(vx, vy, vw, vh);
  ctx.clip();
  ctx.translate(vx, vy);

  // -------------------------------------------------------------------------
  // 1. TOP-LEFT: Tag P1/P2 + POS + LAP + TIME
  // -------------------------------------------------------------------------
  const topW = 248;
  const topH = 44;
  ctx.fillStyle = 'rgba(20, 11, 41, 0.82)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(pad, pad, topW, topH, 8);
  ctx.fill();
  ctx.stroke();

  // Pílula P1 / P2
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(pad + 6, pad + 8, 34, 28, 5);
  ctx.fill();
  ctx.fillStyle = isP1 ? PALETTE.DEEP_NIGHT : PALETTE.WHITE;
  ctx.font = '700 14px "Russo One", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tag, pad + 23, pad + 23);

  // POS
  ctx.textAlign = 'left';
  ctx.fillStyle = '#C2B2E0';
  ctx.font = '700 9px "Chakra Petch", sans-serif';
  ctx.fillText('POS', pad + 50, pad + 13);
  ctx.fillStyle = PALETTE.SUNSET_GOLD;
  ctx.font = '700 16px "Russo One", sans-serif';
  ctx.fillText(`${player.racePosition}º/${player.totalRacers || 10}`, pad + 50, pad + 30);

  // LAP
  ctx.fillStyle = '#C2B2E0';
  ctx.font = '700 9px "Chakra Petch", sans-serif';
  ctx.fillText('LAP', pad + 126, pad + 13);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.font = '700 16px "Russo One", sans-serif';
  ctx.fillText(`${player.lap}/${player.totalLaps || 2}`, pad + 126, pad + 30);

  // TIME
  const timeVal = Math.ceil(player.timeRemaining || 0);
  const lowTime = player.raceStarted && timeVal <= 10 && !player.isRaceFinished;
  ctx.fillStyle = '#C2B2E0';
  ctx.font = '700 9px "Chakra Petch", sans-serif';
  ctx.fillText('TIME', pad + 186, pad + 13);
  ctx.fillStyle = lowTime ? '#FF4F5E' : PALETTE.ELECTRIC_CYAN;
  ctx.font = '700 16px "Russo One", sans-serif';
  ctx.fillText(`${String(timeVal).padStart(2, '0')}s`, pad + 186, pad + 30);

  // -------------------------------------------------------------------------
  // 2. TOP-CENTER: Dica discreta das teclas no início ou aviso de chegada
  // -------------------------------------------------------------------------
  if (player.isRaceFinished && finishGraceTimer !== null) {
    const msg = `CHEGOU EM ${player.finishRank || player.racePosition}º! ENCERRANDO EM ${Math.ceil(finishGraceTimer)}s`;
    ctx.fillStyle = 'rgba(20, 11, 41, 0.88)';
    ctx.strokeStyle = PALETTE.SUNSET_GOLD;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(vw / 2 - 190, pad + 4, 380, 32, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.SUNSET_GOLD;
    ctx.font = '700 13px "Russo One", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(msg, vw / 2, pad + 21);
  } else if (showControlsHint) {
    ctx.fillStyle = 'rgba(20, 11, 41, 0.72)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(vw / 2 - 150, pad + 4, 300, 26, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.WHITE;
    ctx.font = '700 11px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(controlsHint, vw / 2, pad + 17);
  }

  // -------------------------------------------------------------------------
  // 3. BOTTOM-LEFT: Retrato estilo "Doomguy" compacto com borda na cor do jogador
  // -------------------------------------------------------------------------
  const portraitSize = Math.max(58, Math.min(92, Math.round(vh * 0.24)));
  const px = pad;
  const py = vh - portraitSize - pad - 14;

  ctx.fillStyle = 'rgba(20, 11, 41, 0.86)';
  ctx.strokeStyle = player.nitroActive ? PALETTE.ELECTRIC_CYAN : accent;
  ctx.lineWidth = player.nitroActive ? 3 : 2.2;
  ctx.shadowColor = accent;
  ctx.shadowBlur = player.nitroActive ? 14 : 6;
  ctx.beginPath();
  ctx.roundRect(px, py, portraitSize, portraitSize + 16, 8);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  if (faceBundle && typeof faceBundle.getFrameRect === 'function') {
    const faceFrame = faceBundle.getFrameRect(player.faceState || 'NEUTRAL');
    if (faceFrame && faceFrame.image) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(px + 3, py + 3, portraitSize - 6, portraitSize - 6, 5);
      ctx.clip();
      ctx.fillStyle = PALETTE.TWILIGHT_PURPLE;
      ctx.fillRect(px + 3, py + 3, portraitSize - 6, portraitSize - 6);
      ctx.drawImage(
        faceFrame.image,
        faceFrame.sx,
        faceFrame.sy,
        faceFrame.sw,
        faceFrame.sh,
        px + 3,
        py + 3,
        portraitSize - 6,
        portraitSize - 6,
      );
      ctx.restore();
    }
  }

  ctx.fillStyle = accent;
  ctx.font = '700 9px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const shortName = (player.characterName || tag).toUpperCase().slice(0, 13);
  ctx.fillText(shortName, px + portraitSize / 2, py + portraitSize + 8);

  // -------------------------------------------------------------------------
  // 4. BOTTOM-RIGHT: KM/H + GEAR + FUEL (10 segs) + NITRO (3 cápsulas)
  // -------------------------------------------------------------------------
  const dashW = 206;
  const dashH = 92;
  const dx = vw - dashW - pad;
  const dy = vh - dashH - pad;

  ctx.fillStyle = 'rgba(20, 11, 41, 0.84)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(dx, dy, dashW, dashH, 8);
  ctx.fill();
  ctx.stroke();

  // Gear box
  ctx.fillStyle = 'rgba(255, 46, 136, 0.18)';
  ctx.strokeStyle = PALETTE.RETRO_MAGENTA;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(dx + 10, dy + 8, 34, 34, 5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = PALETTE.RETRO_MAGENTA;
  ctx.font = '700 18px "Russo One", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.gear), dx + 27, dy + 26);

  // Speedometer KM/H
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.SUNSET_GOLD;
  ctx.font = '700 26px "Russo One", sans-serif';
  ctx.fillText(String(player.speedKmh).padStart(3, '0'), dx + dashW - 46, dy + 26);

  ctx.fillStyle = PALETTE.ELECTRIC_CYAN;
  ctx.font = '700 10px "Chakra Petch", sans-serif';
  ctx.fillText('KM/H', dx + dashW - 10, dy + 31);

  // Barra compacta de FUEL (10 segmentos)
  const fuelPct = player.fuelPercent ?? 1;
  const fuelColor =
    fuelPct < 0.25 ? PALETTE.ARCADE_RED : fuelPct < 0.5 ? PALETTE.SUNSET_GOLD : PALETTE.ELECTRIC_CYAN;
  const fuelBlink = fuelPct < 0.25 ? 0.45 + 0.55 * Math.abs(Math.sin(performance.now() * 0.012)) : 1;

  ctx.textAlign = 'left';
  ctx.fillStyle = fuelColor;
  ctx.font = '700 9px "Chakra Petch", sans-serif';
  ctx.fillText(player.isOutOfFuel ? 'FUEL • VAZIO!' : fuelPct < 0.25 ? 'FUEL • LOW' : 'FUEL', dx + 10, dy + 52);

  const fuelSegs = 10;
  const fuelLit = Math.ceil(fuelPct * fuelSegs);
  const segAreaW = dashW - 20;
  const fSegW = (segAreaW - (fuelSegs - 1) * 2) / fuelSegs;

  ctx.save();
  ctx.globalAlpha = fuelBlink;
  for (let s = 0; s < fuelSegs; s++) {
    ctx.fillStyle = s < fuelLit ? fuelColor : 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(dx + 10 + s * (fSegW + 2), dy + 58, fSegW, 7);
  }
  ctx.restore();

  // 3 Cápsulas de NITRO
  const nitroPct = (player.nitroPercent ?? 1) * 100;
  const segSize = 100 / 3;
  ctx.fillStyle = player.nitroActive ? '#FFFFFF' : PALETTE.ELECTRIC_CYAN;
  ctx.font = '700 9px "Chakra Petch", sans-serif';
  ctx.fillText('NITRO', dx + 10, dy + 74);

  const capW = (segAreaW - 8) / 3;
  for (let c = 0; c < 3; c++) {
    const cx = dx + 10 + c * (capW + 4);
    const cy = dy + 79;
    const fillRatio = Math.max(0, Math.min(1, (nitroPct - c * segSize) / segSize));

    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.beginPath();
    ctx.roundRect(cx, cy, capW, 7, 999);
    ctx.fill();

    if (fillRatio > 0) {
      const nGrad = ctx.createLinearGradient(cx, cy, cx + capW, cy);
      nGrad.addColorStop(0, PALETTE.ELECTRIC_CYAN);
      nGrad.addColorStop(1, PALETTE.RETRO_MAGENTA);
      ctx.fillStyle = nGrad;
      ctx.beginPath();
      ctx.roundRect(cx, cy, Math.max(4, capW * fillRatio), 7, 999);
      ctx.fill();
    }
  }

  ctx.restore();
}

/**
 * Desenha a linha divisória horizontal estilizada @o3r_retro_arcade entre P1 e P2.
 */
export function drawSplitDivider(ctx, canvasWidth, dividerY) {
  ctx.save();

  ctx.fillStyle = PALETTE.TWILIGHT_PURPLE;
  ctx.fillRect(0, dividerY - 4, canvasWidth, 8);

  const grad = ctx.createLinearGradient(0, dividerY, canvasWidth, dividerY);
  grad.addColorStop(0.0, PALETTE.ELECTRIC_CYAN);
  grad.addColorStop(0.5, PALETTE.SUNSET_GOLD);
  grad.addColorStop(1.0, PALETTE.RETRO_MAGENTA);

  ctx.shadowColor = PALETTE.ELECTRIC_CYAN;
  ctx.shadowBlur = 10;
  ctx.fillStyle = grad;
  ctx.fillRect(0, dividerY - 1.5, canvasWidth, 3);

  ctx.restore();
}

/**
 * Desenha a barra de progresso horizontal centralizada exatamente sobre a
 * linha divisória entre P1 e P2, destacando todos os rivais + P1 (Ciano) e P2 (Magenta).
 */
export function drawSplitProgressBar(ctx, canvasWidth, dividerY, players, track) {
  if (!track || !players || players.length < 2) return;

  const targetDist = Math.max(1, track.totalRaceDistance || track.trackLength * 2);
  const barW = Math.min(460, Math.round(canvasWidth * 0.42));
  const barH = 18;
  const bx = Math.round((canvasWidth - barW) / 2);
  const by = Math.round(dividerY - barH / 2);

  ctx.save();

  // Base em Twilight Purple com borda dourada
  ctx.fillStyle = 'rgba(20, 11, 41, 0.94)';
  ctx.strokeStyle = PALETTE.SUNSET_GOLD;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(bx, by, barW, barH, 999);
  ctx.fill();
  ctx.stroke();

  // Linha interna da pista
  const trackX = bx + 14;
  const trackW = barW - 28;
  const midY = by + barH / 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(trackX, midY);
  ctx.lineTo(trackX + trackW, midY);
  ctx.stroke();

  // Marcadores dos rivais IA
  if (track.racers?.length) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    for (let i = 0; i < track.racers.length; i++) {
      const pct = Math.max(0, Math.min(1, (track.racers[i].totalDistance || 0) / targetDist));
      ctx.beginPath();
      ctx.arc(trackX + pct * trackW, midY, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Marcadores de P1 (Electric Cyan, acima) e P2 (Retro Magenta, abaixo)
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    const isP1 = p.playerIndex === 0;
    const pct = Math.max(0, Math.min(1, (p.totalDistance || 0) / targetDist));
    const px = trackX + pct * trackW;
    const py = midY + (isP1 ? -3 : 3);
    const color = isP1 ? PALETTE.ELECTRIC_CYAN : PALETTE.RETRO_MAGENTA;

    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = PALETTE.DEEP_NIGHT;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Renderiza o frame completo do jogo (1P tela cheia ou 2P split-screen horizontal),
 * incluindo visibilidade cruzada, HUDs compactas por viewport e barra de progresso central.
 */
export function renderSplitScreen(ctx, canvas, players, track, options = {}) {
  if (!players || players.length === 0) return;

  const playerCount = players.length >= 2 ? 2 : 1;
  const viewports = getSplitScreenViewports(canvas.width, canvas.height, playerCount);

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < playerCount; i++) {
    const activePlayer = players[i];
    const otherPlayers =
      playerCount > 1
        ? players.filter((_, idx) => idx !== i)
        : Array.isArray(options.otherPlayers)
          ? options.otherPlayers
          : [];
    renderViewport(ctx, viewports[i], activePlayer, otherPlayers, track.cars || [], track, options);

    if (playerCount === 2 && options.showSplitHud) {
      const faceBundle = options.characterFaces
        ? options.characterFaces.get(activePlayer.characterId)
        : null;
      renderPlayerHUD(ctx, viewports[i], activePlayer, {
        faceBundle,
        showControlsHint: Boolean(options.showControlsHint),
        finishGraceTimer: options.finishGraceTimer ?? null,
      });
    }
  }

  if (playerCount === 2) {
    drawSplitDivider(ctx, canvas.width, viewports[1].y);
    if (options.showSplitHud) {
      drawSplitProgressBar(ctx, canvas.width, viewports[1].y, players, track);
    }
  }
}
