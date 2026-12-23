import { SPRITE_BASE_SCALE } from '../config/sprites.js';
import { PALETTE } from '../config/theme.js';

/**
 * SceneryRenderer — Renderiza objetos de pista (placas, árvores, obstáculos e rivais)
 * com escala perspectiva e recorte vertical de colinas (clipY).
 *
 * Usa a imagem PNG de public/assets/ quando carregada pelo AssetLoader;
 * caso contrário, desenha placeholders geométricos estilizados @o3r_retro_arcade.
 */
export class SceneryRenderer {
  drawSprite(ctx, width, roadWidth, spriteDef, scale, destX, destY, offsetX, offsetY, clipY, sceneryBundle) {
    const destW = spriteDef.w * scale * (width / 2) * (SPRITE_BASE_SCALE * roadWidth);
    const destH = spriteDef.h * scale * (width / 2) * (SPRITE_BASE_SCALE * roadWidth);

    if (destW < 2 || destH < 2) return;

    const x = destX + destW * (offsetX || 0);
    const y = destY + destH * (offsetY || 0);

    const clipH = clipY ? Math.max(0, y + destH - clipY) : 0;
    if (clipH >= destH) return;

    const visibleH = destH - clipH;
    const image = sceneryBundle ? sceneryBundle.getImage(spriteDef.id) : null;

    if (image) {
      const imgW = image.width || image.naturalWidth;
      const imgH = image.height || image.naturalHeight;
      const srcH = imgH - (imgH * clipH) / destH;
      ctx.drawImage(image, 0, 0, imgW, srcH, x, y, destW, visibleH);
      return;
    }

    // Placeholder geométrico estilizado com recorte de colina (clipY)
    ctx.save();
    if (clipH > 0) {
      ctx.beginPath();
      ctx.rect(x - 4, y - 4, destW + 8, visibleH + 4);
      ctx.clip();
    }

    const p = spriteDef.placeholder || { kind: 'billboard' };
    switch (p.kind) {
      case 'billboard':
        this._drawBillboard(ctx, x, y, destW, destH, p);
        break;
      case 'palm':
        this._drawPalm(ctx, x, y, destW, destH, p);
        break;
      case 'pine':
        this._drawPine(ctx, x, y, destW, destH, p);
        break;
      case 'bush':
        this._drawBush(ctx, x, y, destW, destH, p);
        break;
      case 'cone':
        this._drawCone(ctx, x, y, destW, destH, p);
        break;
      case 'barrier':
        this._drawBarrier(ctx, x, y, destW, destH, p);
        break;
      case 'fuel':
        this._drawFuelCan(ctx, x, y, destW, destH, p);
        break;
      case 'van':
        this._drawRivalCar(ctx, x, y, destW, destH, p, true);
        break;
      case 'car':
      default:
        this._drawRivalCar(ctx, x, y, destW, destH, p, false);
        break;
    }

    ctx.restore();
  }

  _drawBillboard(ctx, x, y, w, h, p) {
    const boardH = h * 0.62;
    const poleW = Math.max(2, w * 0.06);

    // Hastes metálicas
    ctx.fillStyle = '#3E2D63';
    ctx.fillRect(x + w * 0.16, y + boardH, poleW, h - boardH);
    ctx.fillRect(x + w * 0.84 - poleW, y + boardH, poleW, h - boardH);

    // Moldura neon
    ctx.fillStyle = p.bg;
    ctx.fillRect(x, y, w, boardH);
    ctx.strokeStyle = p.border;
    ctx.lineWidth = Math.max(1.5, w * 0.025);
    ctx.strokeRect(x, y, w, boardH);

    // Faixa superior
    ctx.fillStyle = p.accent;
    ctx.fillRect(x + w * 0.04, y + boardH * 0.1, w * 0.92, Math.max(2, boardH * 0.09));

    // Texto quando a placa está próxima o suficiente para leitura
    if (w >= 48) {
      ctx.fillStyle = PALETTE.WHITE;
      ctx.font = `700 ${Math.max(8, Math.round(boardH * 0.27))}px "Russo One", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.title || 'O3R', x + w / 2, y + boardH * 0.48);

      if (w >= 76 && p.subtitle) {
        ctx.fillStyle = p.accent;
        ctx.font = `700 ${Math.max(7, Math.round(boardH * 0.15))}px "Chakra Petch", sans-serif`;
        ctx.fillText(p.subtitle, x + w / 2, y + boardH * 0.78);
      }
    }
  }

  _drawPalm(ctx, x, y, w, h, p) {
    const cx = x + w * 0.5;
    const topY = y + h * 0.24;

    // Tronco curvo synthwave
    ctx.strokeStyle = p.trunk;
    ctx.lineWidth = Math.max(2, w * 0.11);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, y + h);
    ctx.quadraticCurveTo(cx + w * 0.12, y + h * 0.58, cx, topY);
    ctx.stroke();

    // Folhas radiantes
    const angles = [-2.6, -2.0, -1.1, -0.5, 0.25];
    angles.forEach((ang, idx) => {
      const len = w * (idx === 2 ? 0.44 : 0.52);
      const ex = cx + Math.cos(ang) * len;
      const ey = topY + Math.sin(ang) * len * 0.75 + h * 0.08;
      ctx.strokeStyle = idx % 2 === 0 ? p.leaves : p.highlight;
      ctx.lineWidth = Math.max(2, w * 0.08);
      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.quadraticCurveTo((cx + ex) / 2, topY - h * 0.08, ex, ey);
      ctx.stroke();
    });
  }

  _drawPine(ctx, x, y, w, h, p) {
    const cx = x + w * 0.5;

    // Tronco
    ctx.fillStyle = p.trunk;
    ctx.fillRect(cx - w * 0.08, y + h * 0.76, w * 0.16, h * 0.24);

    // 3 camadas triangulares
    const tiers = [
      { top: 0.02, bottom: 0.44, halfW: 0.28 },
      { top: 0.24, bottom: 0.64, halfW: 0.4 },
      { top: 0.46, bottom: 0.82, halfW: 0.5 },
    ];

    for (const t of tiers) {
      ctx.fillStyle = p.leaves;
      ctx.beginPath();
      ctx.moveTo(cx, y + h * t.top);
      ctx.lineTo(cx + w * t.halfW, y + h * t.bottom);
      ctx.lineTo(cx - w * t.halfW, y + h * t.bottom);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = p.highlight;
      ctx.lineWidth = Math.max(1, w * 0.018);
      ctx.stroke();
    }
  }

  _drawBush(ctx, x, y, w, h, p) {
    ctx.fillStyle = p.body;
    ctx.beginPath();
    ctx.arc(x + w * 0.3, y + h * 0.66, w * 0.26, 0, Math.PI * 2);
    ctx.arc(x + w * 0.52, y + h * 0.52, w * 0.3, 0, Math.PI * 2);
    ctx.arc(x + w * 0.72, y + h * 0.68, w * 0.24, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = p.highlight;
    ctx.beginPath();
    ctx.arc(x + w * 0.46, y + h * 0.44, w * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawCone(ctx, x, y, w, h, p) {
    const cx = x + w * 0.5;
    // Base
    ctx.fillStyle = PALETTE.DEEP_NIGHT;
    ctx.fillRect(x + w * 0.12, y + h * 0.86, w * 0.76, h * 0.14);

    // Corpo do cone
    ctx.fillStyle = p.body;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.1, y + h * 0.08);
    ctx.lineTo(cx + w * 0.1, y + h * 0.08);
    ctx.lineTo(cx + w * 0.36, y + h * 0.88);
    ctx.lineTo(cx - w * 0.36, y + h * 0.88);
    ctx.closePath();
    ctx.fill();

    // Faixa refletiva
    ctx.fillStyle = p.stripe;
    ctx.fillRect(cx - w * 0.22, y + h * 0.42, w * 0.44, h * 0.16);
  }

  _drawFuelCan(ctx, x, y, w, h, p) {
    // Leve flutuação arcade para destacar o item coletável na pista
    const bob = Math.sin(performance.now() * 0.007) * Math.min(6, h * 0.06);
    const fy = y + bob;

    // Sombra no asfalto
    ctx.fillStyle = 'rgba(10, 4, 24, 0.48)';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.5, y + h * 0.96, w * 0.36, Math.max(2, h * 0.06), 0, 0, Math.PI * 2);
    ctx.fill();

    // Halo retrô dourado ao redor do galão
    ctx.fillStyle = 'rgba(255, 158, 44, 0.22)';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.5, fy + h * 0.56, w * 0.52, h * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    const bodyX = x + w * 0.14;
    const bodyY = fy + h * 0.22;
    const bodyW = w * 0.72;
    const bodyH = h * 0.7;

    // Bico inclinado (nozzle) em Sunset Gold
    ctx.fillStyle = p.border || PALETTE.SUNSET_GOLD;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.2, bodyY + h * 0.04);
    ctx.lineTo(x + w * 0.12, fy + h * 0.05);
    ctx.lineTo(x + w * 0.28, fy + h * 0.02);
    ctx.lineTo(x + w * 0.36, bodyY + h * 0.04);
    ctx.closePath();
    ctx.fill();

    // Alça superior do galão
    ctx.strokeStyle = p.border || PALETTE.SUNSET_GOLD;
    ctx.lineWidth = Math.max(2, w * 0.065);
    ctx.strokeRect(x + w * 0.44, fy + h * 0.09, w * 0.34, h * 0.14);

    // Corpo principal em Arcade Red (#D92B3A) com borda Sunset Gold (#FF9E2C)
    ctx.fillStyle = p.body || PALETTE.ARCADE_RED;
    ctx.fillRect(bodyX, bodyY, bodyW, bodyH);

    ctx.strokeStyle = p.border || PALETTE.SUNSET_GOLD;
    ctx.lineWidth = Math.max(1.8, w * 0.045);
    ctx.strokeRect(bodyX, bodyY, bodyW, bodyH);

    // Faixa de destaque interna + texto "FUEL"
    ctx.fillStyle = 'rgba(20, 11, 41, 0.72)';
    ctx.fillRect(bodyX + bodyW * 0.08, bodyY + bodyH * 0.26, bodyW * 0.84, bodyH * 0.44);

    if (w >= 28) {
      ctx.fillStyle = p.accent || PALETTE.WHITE;
      ctx.font = `700 ${Math.max(8, Math.round(bodyH * 0.3))}px "Russo One", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.label || 'FUEL', x + w * 0.5, bodyY + bodyH * 0.49);
    }
  }

  _drawBarrier(ctx, x, y, w, h, p) {
    // Pés
    ctx.fillStyle = '#332257';
    ctx.fillRect(x + w * 0.12, y + h * 0.55, w * 0.1, h * 0.45);
    ctx.fillRect(x + w * 0.78, y + h * 0.55, w * 0.1, h * 0.45);

    // Prancha zebrada
    ctx.fillStyle = p.body;
    ctx.fillRect(x, y + h * 0.22, w, h * 0.36);

    ctx.fillStyle = p.stripe;
    const stripes = 4;
    const sw = w / (stripes * 2);
    for (let i = 0; i < stripes; i++) {
      ctx.fillRect(x + i * sw * 2 + sw * 0.3, y + h * 0.22, sw * 0.9, h * 0.36);
    }
  }

  _drawRivalCar(ctx, x, y, w, h, p, isVan) {
    // Sombra
    ctx.fillStyle = 'rgba(10, 4, 24, 0.5)';
    ctx.fillRect(x + w * 0.06, y + h * 0.86, w * 0.88, h * 0.14);

    // Pneus traseiros
    ctx.fillStyle = '#0D0818';
    ctx.fillRect(x + w * 0.06, y + h * 0.64, w * 0.2, h * 0.32);
    ctx.fillRect(x + w * 0.74, y + h * 0.64, w * 0.2, h * 0.32);

    // Carroceria principal
    const bodyTop = isVan ? 0.12 : 0.36;
    ctx.fillStyle = p.body;
    ctx.fillRect(x + w * 0.05, y + h * bodyTop, w * 0.9, h * (0.82 - bodyTop));

    // Teto / Cabine (para carros esportivos/sedans)
    if (!isVan) {
      ctx.fillStyle = p.trim;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.16, y + h * 0.38);
      ctx.lineTo(x + w * 0.24, y + h * 0.08);
      ctx.lineTo(x + w * 0.76, y + h * 0.08);
      ctx.lineTo(x + w * 0.84, y + h * 0.38);
      ctx.closePath();
      ctx.fill();
    }

    // Vidro traseiro
    ctx.fillStyle = '#1D1238';
    const glassTop = isVan ? 0.18 : 0.14;
    const glassH = isVan ? 0.26 : 0.2;
    ctx.fillRect(x + w * 0.22, y + h * glassTop, w * 0.56, h * glassH);

    // Lanternas traseiras
    ctx.fillStyle = p.taillight;
    ctx.fillRect(x + w * 0.1, y + h * 0.54, w * 0.2, h * 0.14);
    ctx.fillRect(x + w * 0.7, y + h * 0.54, w * 0.2, h * 0.14);

    // Para-choque
    ctx.fillStyle = p.trim;
    ctx.fillRect(x + w * 0.04, y + h * 0.72, w * 0.92, h * 0.13);

    // Placa corporativa cômica quando próximo
    if (w >= 46 && p.label) {
      ctx.fillStyle = PALETTE.WHITE;
      ctx.fillRect(x + w * 0.37, y + h * 0.55, w * 0.26, h * 0.15);
      ctx.fillStyle = PALETTE.DEEP_NIGHT;
      ctx.font = `700 ${Math.max(7, Math.round(h * 0.13))}px "Chakra Petch", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.label, x + w * 0.5, y + h * 0.63);
    }
  }
}
