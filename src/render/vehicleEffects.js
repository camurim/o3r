import { DEFAULT_VISUAL_CONFIG, VEHICLE_TYPES } from '../config/characters.js';
import { getTurbineOffsets, getWheelOffsets } from '../config/sprites.js';
import { PALETTE } from '../config/theme.js';

const TREAD_SCROLL_SPEED = 9.5; // Ciclos de ranhura por segundo em velocidade máxima
const WHEEL_SPIN_SPEED = 22.0; // Velocidade angular (rad/s) dos aros laterais expostos
const MAX_TIRE_PARTICLES = 64;
const MAX_HOVER_PARTICLES = 72;

/**
 * Cria o estado mutável compartilhado pelos renderizadores de efeito do jogador.
 */
export function createVehicleEffectsState() {
  return {
    wheelScrollOffset: 0,
    wheelSpinAngle: 0,
    tireParticles: [],
    hoverParticles: [],
    tireEmitCarry: 0,
    hoverEmitCarry: 0,
  };
}

/**
 * Limpa partículas e acumuladores ao reiniciar corrida ou trocar de pista.
 */
export function resetVehicleEffectsState(state) {
  if (!state) return;
  state.wheelScrollOffset = 0;
  state.wheelSpinAngle = 0;
  state.tireParticles.length = 0;
  state.hoverParticles.length = 0;
  state.tireEmitCarry = 0;
  state.hoverEmitCarry = 0;
}

/**
 * Calcula a elevação vertical e balanço aerodinâmico do veículo.
 * - Para 'wheeled': retorna 0 (assentado no asfalto).
 * - Para 'hover': aplica hoverHeight + oscilação senoidal suave + balanço extra em curvas.
 *
 * @param {object} params
 * @returns {{ liftY: number, bobNormalized: number, swayX: number }}
 */
export function computeVehicleElevation({
  vehicleType = VEHICLE_TYPES.WHEELED,
  visualConfig = null,
  turnState = 'straight',
  tiltAngle = 0,
  timeSec = 0,
  phaseOffset = 0,
  scaleFactor = 1,
}) {
  if (vehicleType !== VEHICLE_TYPES.HOVER) {
    return { liftY: 0, bobNormalized: 0, swayX: 0 };
  }

  const defaults = DEFAULT_VISUAL_CONFIG[VEHICLE_TYPES.HOVER];
  const cfg = visualConfig || defaults;
  const hoverHeight = cfg.hoverHeight ?? defaults.hoverHeight;
  const bobAmp = cfg.hoverBobAmplitude ?? defaults.hoverBobAmplitude;
  const bobSpeed = cfg.hoverBobSpeed ?? defaults.hoverBobSpeed;

  const primarySin = Math.sin(timeSec * bobSpeed + phaseOffset);
  const isTurning = turnState !== 'straight';
  // Leve balanço aerodinâmico adicional em curvas para sensação de sustentação
  const turnLiftWave = isTurning
    ? Math.sin(timeSec * (bobSpeed * 1.55) + phaseOffset * 1.3) * (bobAmp * 0.4)
    : 0;
  const swayX = isTurning ? (tiltAngle || (turnState === 'left' ? -0.6 : 0.6)) * 5 * scaleFactor : 0;

  const rawBob = primarySin * bobAmp + turnLiftWave;
  const liftY = Math.max(0, (hoverHeight + rawBob) * scaleFactor);
  const bobNormalized = Math.max(-1, Math.min(1, rawBob / Math.max(1, bobAmp * 1.4)));

  return { liftY, bobNormalized, swayX };
}

/**
 * Despacha a renderização de efeitos conforme o tipo de propulsão ('wheeled' | 'hover').
 */
export function renderVehicleEffects(vehicleType, ctx, state, params) {
  if (vehicleType === VEHICLE_TYPES.HOVER) {
    renderHoverEffects(ctx, state, params);
  } else {
    renderWheeledEffects(ctx, state, params);
  }
}

// ============================================================================
// WHEELED EFFECTS (Carros tradicionais com pneus: sombra fixa, poeira e ranhuras)
// ============================================================================

export function renderWheeledEffects(ctx, state, params) {
  const {
    phase = 'under',
    isRival = false,
    characterId,
    turnState = 'straight',
    destX,
    destY,
    destW,
    destH,
    groundCenterX,
    groundY,
    speedPct = 0,
    dt = 1 / 60,
    player = null,
    clipY = 0,
  } = params;

  if (phase === 'under') {
    if (isRival) {
      if (destW > 18 && (!clipY || groundY - 1 < clipY)) {
        ctx.fillStyle = 'rgba(10, 4, 24, 0.45)';
        ctx.beginPath();
        ctx.ellipse(groundCenterX, groundY - 1, destW * 0.36, Math.max(2, destH * 0.035), 0, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    // 1. Sombra de contato fixa no asfalto (independente do bounce do sprite)
    drawWheeledContactShadow(ctx, groundCenterX, groundY - 3, destW);

    // 2. Partículas leves de asfalto/poeira saindo da base dos pneus traseiros
    if (state && player) {
      const wheels = getWheelOffsets(characterId, turnState);
      state.wheelScrollOffset = (state.wheelScrollOffset + speedPct * dt * TREAD_SCROLL_SPEED) % 1;
      state.wheelSpinAngle = (state.wheelSpinAngle + speedPct * dt * WHEEL_SPIN_SPEED) % (Math.PI * 2);
      updateAndDrawTireParticles(ctx, state, dt, player, wheels, destX, destY, destW, destH, groundY);
    }
    return;
  }

  if (phase === 'over' && !isRival && state && speedPct > 0.005) {
    const wheels = getWheelOffsets(characterId, turnState);
    drawTireTreadScroll(ctx, state.wheelScrollOffset, wheels, destX, destY, destW, destH, speedPct);
    drawWheelRimSpin(ctx, state.wheelSpinAngle, wheels, destX, destY, destW, destH, speedPct);
  }
}

function drawWheeledContactShadow(ctx, cx, cy, destW) {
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

function drawTireTreadScroll(ctx, scrollOffset, wheels, destX, destY, destW, destH, speedPct) {
  const treadBands = 3;
  const motionAlpha = Math.min(1, 0.45 + speedPct * 0.55);

  for (let i = 0; i < wheels.length; i++) {
    const wheel = wheels[i];
    const wx = destX + wheel.x * destW;
    const wy = destY + wheel.y * destH;
    const ww = wheel.w * destW;
    const wh = wheel.h * destH;

    const spacing = wh / treadBands;
    const scrollPx = scrollOffset * spacing;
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
 * Renderiza efeito de rotação dos raios/calotas nos aros laterais expostos
 * (ex: rodas dianteiras e traseiras de veículos monoposto/open-wheel em curvas).
 */
function drawWheelRimSpin(ctx, spinAngle, wheels, destX, destY, destW, destH, speedPct) {
  const spokes = 5;
  const motionAlpha = Math.min(1, 0.28 + speedPct * 0.62);

  for (let i = 0; i < wheels.length; i++) {
    const rim = wheels[i].rim;
    if (!rim) continue;

    const cx = destX + rim.cx * destW;
    const cy = destY + rim.cy * destH;
    const rx = rim.rx * destW;
    const ry = rim.ry * destH;
    if (rx < 2 || ry < 2) continue;

    const dir = rim.dir ?? 1;
    const angle = spinAngle * dir;

    ctx.save();
    ctx.translate(cx, cy);
    if (rim.tilt) ctx.rotate(rim.tilt);

    // Recorte elíptico respeitando a perspectiva da roda
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();

    // Suaviza levemente os raios estáticos da arte em alta velocidade (motion blur)
    ctx.fillStyle = `rgba(180, 190, 205, ${(0.22 * motionAlpha).toFixed(3)})`;
    ctx.fillRect(-rx, -ry, rx * 2, ry * 2);

    // Projeta raios rotativos em espaço unitário escalado pela elipse (rx, ry)
    ctx.scale(rx, ry);
    ctx.lineCap = 'round';

    for (let s = 0; s < spokes; s++) {
      const a = angle + (s * Math.PI * 2) / spokes;
      const cos = Math.cos(a);
      const sin = Math.sin(a);

      // Sombra do raio girando
      ctx.strokeStyle = `rgba(15, 18, 28, ${(0.55 * motionAlpha).toFixed(3)})`;
      ctx.lineWidth = 0.22;
      ctx.beginPath();
      ctx.moveTo(cos * 0.18, sin * 0.18);
      ctx.lineTo(cos * 0.92, sin * 0.92);
      ctx.stroke();

      // Brilho metálico na borda do raio
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.38 * motionAlpha).toFixed(3)})`;
      ctx.lineWidth = 0.1;
      ctx.beginPath();
      ctx.moveTo(cos * 0.22, sin * 0.22);
      ctx.lineTo(cos * 0.88, sin * 0.88);
      ctx.stroke();
    }

    // Cubo central metálico
    ctx.fillStyle = `rgba(220, 228, 240, ${(0.5 * motionAlpha).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(0, 0, 0.22, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

function updateAndDrawTireParticles(ctx, state, dt, player, wheels, destX, destY, destW, destH, groundY) {
  const speedPct = player.speedPercent;
  const revPct = player.revLevel || 0;
  const isRevving = revPct > 0.15 && speedPct < 0.02;
  const isTurning = player.turnState !== 'straight';
  const particleWheels = wheels.filter((w) => w.emitParticles !== false);

  if ((speedPct > 0.08 || isRevving) && particleWheels.length > 0) {
    let emitRate = isRevving ? revPct * 26 : speedPct * 22;
    if (isTurning) emitRate *= 1.85;
    if (player.isOffRoad) emitRate *= 2.4;

    state.tireEmitCarry += emitRate * dt;
    const toSpawn = Math.floor(state.tireEmitCarry);
    state.tireEmitCarry -= toSpawn;

    const intensity = isRevving ? revPct : speedPct;

    for (let n = 0; n < toSpawn; n++) {
      if (state.tireParticles.length >= MAX_TIRE_PARTICLES) {
        state.tireParticles.shift();
      }

      const wheel = particleWheels[n % particleWheels.length];
      const baseX = destX + (wheel.x + wheel.w * 0.5) * destW + (Math.random() - 0.5) * (wheel.w * destW * 0.7);
      const baseY = Math.min(groundY - 2, destY + (wheel.y + wheel.h) * destH);
      const turnDrift = isRevving ? 0 : -player.tiltAngle * (45 + speedPct * 70);
      const maxLife = player.isOffRoad ? 0.36 + Math.random() * 0.22 : 0.24 + Math.random() * 0.16;

      state.tireParticles.push({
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

  for (let i = state.tireParticles.length - 1; i >= 0; i--) {
    const p = state.tireParticles[i];
    p.life -= dt;
    if (p.life <= 0) {
      state.tireParticles.splice(i, 1);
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

// ============================================================================
// HOVER EFFECTS (Veículos voadores: sombra projetada dinâmica, 4 turbinas e empuxo)
// ============================================================================

export function renderHoverEffects(ctx, state, params) {
  const {
    phase = 'under',
    isRival = false,
    characterId,
    turnState = 'straight',
    visualConfig = DEFAULT_VISUAL_CONFIG[VEHICLE_TYPES.HOVER],
    destX,
    destY,
    destW,
    destH,
    groundCenterX,
    groundY,
    bobNormalized = 0,
    speedPct = 0,
    nitroActive = false,
    revPct = 0,
    timeSec = performance.now() / 1000,
    dt = 1 / 60,
    clipY = 0,
  } = params;

  const turbines = getTurbineOffsets(characterId, turnState);

  if (phase === 'under') {
    // 1. Sombra projetada no asfalto: encolhe e suaviza conforme o veículo sobe no bobbing
    if (!clipY || groundY - 2 < clipY) {
      drawHoverProjectedShadow(ctx, groundCenterX, groundY - 2, destW, destH, visualConfig, bobNormalized, isRival);
    }

    // 2. Partículas de empuxo/ar e faíscas descendo das turbinas até o asfalto (para o jogador)
    if (!isRival && state) {
      updateAndDrawHoverParticles(
        ctx,
        state,
        dt,
        turbines,
        destX,
        destY,
        destW,
        destH,
        groundY,
        speedPct,
        nitroActive,
        revPct,
      );
    }

    // 3. Chamas animadas nas 4 turbinas (atrás/sob a carenagem)
    if (destW > 14) {
      drawTurbineFlames(
        ctx,
        turbines,
        destX,
        destY,
        destW,
        destH,
        speedPct,
        nitroActive,
        revPct,
        timeSec,
        clipY,
      );
    }
    return;
  }

  // Brilho suave na boca das turbinas sobre o sprite
  if (phase === 'over' && destW > 24) {
    drawTurbineNozzleGlow(ctx, turbines, destX, destY, destW, destH, speedPct, nitroActive, timeSec, clipY);
  }
}

function drawHoverProjectedShadow(ctx, cx, cy, destW, destH, visualConfig, bobNormalized, isRival) {
  const defaults = DEFAULT_VISUAL_CONFIG[VEHICLE_TYPES.HOVER];
  const baseScale = visualConfig?.shadowScale ?? defaults.shadowScale;
  const baseAlpha = visualConfig?.shadowAlpha ?? defaults.shadowAlpha;

  // Quanto maior o bobNormalized (+1 = mais alto), menor e mais suave fica a sombra
  const heightFactor = 1 - bobNormalized * 0.14;
  const rx = destW * 0.42 * baseScale * heightFactor;
  const ry = Math.max(2, (isRival ? destH * 0.036 : 15) * baseScale * heightFactor);
  const alphaCenter = Math.max(0.12, baseAlpha * (1 - bobNormalized * 0.18));

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / Math.max(1, rx));

  const grad = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
  grad.addColorStop(0, `rgba(8, 3, 20, ${alphaCenter.toFixed(3)})`);
  grad.addColorStop(0.6, `rgba(18, 8, 42, ${(alphaCenter * 0.55).toFixed(3)})`);
  grad.addColorStop(1, 'rgba(8, 3, 20, 0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTurbineFlames(ctx, turbines, destX, destY, destW, destH, speedPct, nitroActive, revPct, timeSec, clipY) {
  const thrust = Math.max(0.25, Math.min(1.4, 0.3 + speedPct * 0.75 + revPct * 0.35 + (nitroActive ? 0.55 : 0)));

  ctx.save();
  if (clipY) {
    ctx.beginPath();
    ctx.rect(0, 0, ctx.canvas.width, clipY);
    ctx.clip();
  }
  ctx.globalCompositeOperation = 'screen';

  for (let i = 0; i < turbines.length; i++) {
    const t = turbines[i];
    const depth = t.depth ?? 1.0;
    const tx = destX + t.x * destW;
    const ty = destY + t.y * destH;
    const halfW = Math.max(2, (t.w * destW) * (nitroActive ? 0.62 : 0.48));

    // Flicker contínuo (Math.sin + ruído leve) para chama viva; turbinas dianteiras ficam mais sutis por perspectiva
    const flicker = 0.86 + Math.sin(timeSec * 42 + i * 2.1) * 0.1 + (Math.random() - 0.5) * 0.14;
    const flameH = Math.max(4, t.h * destH * thrust * flicker);

    ctx.globalAlpha = 0.35 + depth * 0.65;

    // 1. Halo externo (Electric Cyan padrão, Retro Magenta + Electric Cyan no Nitro)
    const outerGrad = ctx.createLinearGradient(tx, ty, tx, ty + flameH);
    if (nitroActive) {
      outerGrad.addColorStop(0, 'rgba(0, 212, 255, 0.95)');
      outerGrad.addColorStop(0.55, 'rgba(255, 46, 136, 0.78)');
      outerGrad.addColorStop(1, 'rgba(255, 46, 136, 0)');
    } else {
      outerGrad.addColorStop(0, 'rgba(0, 212, 255, 0.88)');
      outerGrad.addColorStop(0.58, 'rgba(255, 158, 44, 0.52)');
      outerGrad.addColorStop(1, 'rgba(255, 158, 44, 0)');
    }

    ctx.fillStyle = outerGrad;
    ctx.beginPath();
    ctx.moveTo(tx - halfW, ty);
    ctx.quadraticCurveTo(tx - halfW * 0.65, ty + flameH * 0.6, tx, ty + flameH);
    ctx.quadraticCurveTo(tx + halfW * 0.65, ty + flameH * 0.6, tx + halfW, ty);
    ctx.closePath();
    ctx.fill();

    // 2. Camada intermediária (Sunset Gold no normal, Electric Cyan intenso no Nitro)
    const midH = flameH * 0.72;
    const midW = halfW * 0.68;
    const midGrad = ctx.createLinearGradient(tx, ty, tx, ty + midH);
    if (nitroActive) {
      midGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      midGrad.addColorStop(0.5, 'rgba(0, 212, 255, 0.85)');
      midGrad.addColorStop(1, 'rgba(255, 46, 136, 0)');
    } else {
      midGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
      midGrad.addColorStop(0.55, 'rgba(255, 158, 44, 0.78)');
      midGrad.addColorStop(1, 'rgba(0, 212, 255, 0)');
    }

    ctx.fillStyle = midGrad;
    ctx.beginPath();
    ctx.moveTo(tx - midW, ty);
    ctx.lineTo(tx, ty + midH);
    ctx.lineTo(tx + midW, ty);
    ctx.closePath();
    ctx.fill();

    // 3. Núcleo branco quente na saída da turbina
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.ellipse(tx, ty + flameH * 0.14, midW * 0.55, Math.max(2, flameH * 0.2), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawTurbineNozzleGlow(ctx, turbines, destX, destY, destW, destH, speedPct, nitroActive, timeSec, clipY) {
  ctx.save();
  if (clipY) {
    ctx.beginPath();
    ctx.rect(0, 0, ctx.canvas.width, clipY);
    ctx.clip();
  }
  ctx.globalCompositeOperation = 'screen';

  const pulse = 0.75 + Math.sin(timeSec * 28) * 0.25;
  const baseRadius = Math.max(4, destW * (nitroActive ? 0.052 : 0.036));
  const alpha = (0.28 + speedPct * 0.24 + (nitroActive ? 0.26 : 0)) * pulse;

  for (let i = 0; i < turbines.length; i++) {
    const t = turbines[i];
    const depth = t.depth ?? 1.0;
    const tx = destX + t.x * destW;
    const ty = destY + t.y * destH;
    const radius = baseRadius * (0.55 + depth * 0.45);
    const localAlpha = alpha * depth;
    const grad = ctx.createRadialGradient(tx, ty, 1, tx, ty, radius);
    grad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(0.95, localAlpha).toFixed(3)})`);
    grad.addColorStop(
      0.55,
      nitroActive
        ? `rgba(255, 46, 136, ${(localAlpha * 0.7).toFixed(3)})`
        : `rgba(0, 212, 255, ${(localAlpha * 0.65).toFixed(3)})`,
    );
    grad.addColorStop(1, 'rgba(0, 212, 255, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(tx, ty, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function updateAndDrawHoverParticles(
  ctx,
  state,
  dt,
  turbines,
  destX,
  destY,
  destW,
  destH,
  groundY,
  speedPct,
  nitroActive,
  revPct,
) {
  if (turbines.length > 0) {
    const emitRate = (14 + speedPct * 26 + revPct * 16) * (nitroActive ? 1.85 : 1);
    state.hoverEmitCarry += emitRate * dt;
    const toSpawn = Math.floor(state.hoverEmitCarry);
    state.hoverEmitCarry -= toSpawn;

    for (let n = 0; n < toSpawn; n++) {
      if (state.hoverParticles.length >= MAX_HOVER_PARTICLES) {
        state.hoverParticles.shift();
      }

      const turbine = turbines[n % turbines.length];
      const isWave = n % 3 === 0;
      const sx = destX + turbine.x * destW + (Math.random() - 0.5) * (turbine.w * destW * 0.6);
      const sy = destY + turbine.y * destH + 4;
      const maxLife = isWave ? 0.28 + Math.random() * 0.14 : 0.22 + Math.random() * 0.16;

      state.hoverParticles.push({
        x: sx,
        y: sy,
        vx: (Math.random() - 0.5) * (isWave ? 36 : 58),
        vy: (isWave ? 75 : 110) + speedPct * 65 + (nitroActive ? 60 : 0),
        size: isWave ? 6 + Math.random() * 5 : 2.2 + Math.random() * 2.8,
        grow: isWave ? 42 : 4,
        life: maxLife,
        maxLife,
        isWave,
        color: nitroActive
          ? n % 2 === 0
            ? PALETTE.ELECTRIC_CYAN
            : PALETTE.RETRO_MAGENTA
          : n % 2 === 0
            ? PALETTE.ELECTRIC_CYAN
            : PALETTE.SUNSET_GOLD,
        groundY,
      });
    }
  }

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = state.hoverParticles.length - 1; i >= 0; i--) {
    const p = state.hoverParticles[i];
    p.life -= dt;
    if (p.life <= 0) {
      state.hoverParticles.splice(i, 1);
      continue;
    }

    p.x += p.vx * dt;
    p.y = Math.min(p.groundY + 2, p.y + p.vy * dt);
    p.size += p.grow * dt;

    const t = p.life / p.maxLife;
    if (p.isWave) {
      // Onda de ar/calor achatada no impacto com o asfalto
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = t * 0.42;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size * 0.9, p.size * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Faísca de empuxo brilhante
      ctx.fillStyle = p.color;
      ctx.globalAlpha = t * 0.85;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.2, p.size * t), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
