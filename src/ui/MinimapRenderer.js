import { PLAYER_Z } from '../config/constants.js';
import { PALETTE } from '../config/theme.js';
import { clamp, wrap } from '../engine/math.js';

const CURVE_ANGLE_SCALE = 0.0036;

/**
 * MinimapRenderer — Gera automaticamente o minimapa 2D wireframe/neon a partir
 * das curvas de `track.segments` e renderiza a barra horizontal de progresso
 * (0% -> 100%) com os 10 participantes em tempo real.
 */
export class MinimapRenderer {
  constructor({ minimapCanvas, progressCanvas, progressPctLabel } = {}) {
    this.minimapCanvas = minimapCanvas || document.getElementById('hud-minimap-canvas');
    this.minimapCtx = this.minimapCanvas ? this.minimapCanvas.getContext('2d') : null;

    this.progressCanvas = progressCanvas || document.getElementById('hud-progress-canvas');
    this.progressCtx = this.progressCanvas ? this.progressCanvas.getContext('2d') : null;
    this.progressPctLabel = progressPctLabel || document.getElementById('hud-progress-pct');

    this._trackId = null;
    this._points = [];
    this._lastPctText = '';
  }

  /**
   * Pré-calcula os pontos 2D normalizados da pista integrando o ângulo acumulado
   * pelas curvas de `track.segments`.
   */
  setTrack(track) {
    if (!track || !track.segments?.length || !this.minimapCanvas) return;

    this._trackId = track.id;
    const segments = track.segments;
    const rawPoints = [];

    let x = 0;
    let y = 0;
    let angle = -Math.PI / 2; // Começa apontando para cima

    for (let i = 0; i < segments.length; i++) {
      angle += (segments[i].curve || 0) * CURVE_ANGLE_SCALE;
      x += Math.cos(angle);
      y += Math.sin(angle);
      rawPoints.push({ x, y });
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (let i = 0; i < rawPoints.length; i++) {
      const p = rawPoints[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }

    const pad = 14;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanY);

    const offsetX = (w - spanX * scale) / 2 - minX * scale;
    const offsetY = (h - spanY * scale) / 2 - minY * scale;

    this._points = rawPoints.map((p) => ({
      x: p.x * scale + offsetX,
      y: p.y * scale + offsetY,
    }));
  }

  update(track, player) {
    if (!track) return;
    if (track.id !== this._trackId || this._points.length !== track.segments.length) {
      this.setTrack(track);
    }

    this._renderMinimap(track, player);
    this._renderProgressBar(track, player);
  }

  _renderMinimap(track, player) {
    const ctx = this.minimapCtx;
    const canvas = this.minimapCanvas;
    if (!ctx || !canvas || this._points.length < 2) return;

    const w = canvas.width;
    const h = canvas.height;
    const points = this._points;
    const total = points.length;

    ctx.clearRect(0, 0, w, h);

    // Traçado wireframe/neon (borda neon derivada da paleta da pista + asfalto escuro interno)
    const accentColor = track.palette?.road?.LIGHT?.rumble || PALETTE.RETRO_MAGENTA;

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const tracePath = () => {
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      const step = Math.max(1, Math.floor(total / 260));
      for (let i = step; i < total; i += step) {
        ctx.lineTo(points[i].x, points[i].y);
      }
      ctx.lineTo(points[total - 1].x, points[total - 1].y);
    };

    // Halo / borda neon
    tracePath();
    ctx.strokeStyle = accentColor;
    ctx.shadowColor = accentColor;
    ctx.shadowBlur = 8;
    ctx.lineWidth = 5.5;
    ctx.stroke();

    // Miolo escuro do traçado
    ctx.shadowBlur = 0;
    tracePath();
    ctx.strokeStyle = '#170C2E';
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // Linha de largada/chegada
    const startPt = points[0];
    ctx.fillStyle = PALETTE.WHITE;
    ctx.fillRect(startPt.x - 4, startPt.y - 1.5, 8, 3);

    // Rivais do grid (pontos menores)
    if (track.racers?.length) {
      for (let i = 0; i < track.racers.length; i++) {
        const racer = track.racers[i];
        const segIdx = Math.floor(wrap(racer.z, 0, track.trackLength) / track.segmentLength) % total;
        const pt = points[segIdx];
        if (!pt) continue;

        ctx.fillStyle = PALETTE.RETRO_MAGENTA;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Ponto do jogador em destaque neon
    const playerZ = wrap(player.position, PLAYER_Z, track.trackLength);
    const playerIdx = Math.floor(playerZ / track.segmentLength) % total;
    const playerPt = points[playerIdx] || points[0];

    ctx.shadowColor = PALETTE.ELECTRIC_CYAN;
    ctx.shadowBlur = 10;
    ctx.fillStyle = PALETTE.ELECTRIC_CYAN;
    ctx.beginPath();
    ctx.arc(playerPt.x, playerPt.y, 4.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = PALETTE.WHITE;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();
  }

  _renderProgressBar(track, player) {
    const ctx = this.progressCtx;
    const canvas = this.progressCanvas;
    if (!ctx || !canvas) return;

    const w = canvas.width;
    const h = canvas.height;
    const padX = 14;
    const lineY = Math.round(h * 0.54);
    const barW = w - padX * 2;
    const targetDist = track.totalRaceDistance || track.trackLength * (track.laps || 2);
    const playerProg = clamp(player.totalDistance / Math.max(1, targetDist), 0, 1);

    const pctText = `${Math.round(playerProg * 100)}%`;
    if (this.progressPctLabel && this._lastPctText !== pctText) {
      this._lastPctText = pctText;
      this.progressPctLabel.textContent = pctText;
    }

    ctx.clearRect(0, 0, w, h);

    // Trilho base (0% -> 100%)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.roundRect(padX, lineY - 3, barW, 6, 3);
    ctx.fill();

    // Preenchimento do progresso do jogador
    if (playerProg > 0) {
      const grad = ctx.createLinearGradient(padX, 0, padX + barW, 0);
      grad.addColorStop(0, PALETTE.ELECTRIC_CYAN);
      grad.addColorStop(1, PALETTE.SUNSET_GOLD);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(padX, lineY - 3, Math.max(6, barW * playerProg), 6, 3);
      ctx.fill();
    }

    // Marcação de volta intermediária (50% quando 2 voltas)
    const laps = track.laps || 2;
    if (laps > 1) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      for (let l = 1; l < laps; l++) {
        const mx = padX + (barW * l) / laps;
        ctx.fillRect(mx - 1, lineY - 6, 2, 12);
      }
    }

    // Bandeira quadriculada na linha de chegada (100%)
    const finishX = padX + barW;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 2; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? PALETTE.WHITE : PALETTE.DEEP_NIGHT;
        ctx.fillRect(finishX - 3 + c * 3, lineY - 9 + r * 3, 3, 3);
      }
    }

    // 9 rivais do grid ao longo da barra (pontos menores Retro Magenta / branco)
    if (track.racers?.length) {
      for (let i = 0; i < track.racers.length; i++) {
        const racer = track.racers[i];
        const prog = clamp((racer.totalDistance || 0) / Math.max(1, targetDist), 0, 1);
        const rx = padX + barW * prog;

        ctx.fillStyle = PALETTE.RETRO_MAGENTA;
        ctx.beginPath();
        ctx.arc(rx, lineY, 3.6, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // Marcador do jogador em destaque maior (Sunset Gold + contorno Electric Cyan/branco)
    const px = padX + barW * playerProg;
    ctx.save();
    ctx.shadowColor = PALETTE.SUNSET_GOLD;
    ctx.shadowBlur = 10;
    ctx.fillStyle = PALETTE.SUNSET_GOLD;
    ctx.beginPath();
    ctx.arc(px, lineY, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = PALETTE.ELECTRIC_CYAN;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
}
