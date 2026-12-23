import { GAME_CONFIG } from '../config/constants.js';
import { PALETTE } from '../config/theme.js';

/**
 * Procedural multi-layer retro sunset parallax renderer.
 * Pre-renders tileable synthwave mountains and OutOfOffice skyline onto offscreen
 * canvases for crisp 60fps scrolling with curves and hill elevation.
 */
export class ParallaxBackground {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.horizonY = Math.round(height * 0.52);

    this.stars = this._createStars(55);
    this.mountainCanvas = this._createMountainLayer(width, Math.round(height * 0.36));
    this.cityCanvas = this._createCityLayer(width, Math.round(height * 0.28));
  }

  render(ctx, player, playerY) {
    const { width, height } = this;
    const resolution = height / 480;

    // Vertical horizon shift on hills (clamped so sky always covers top)
    const skyShiftY = Math.round(resolution * GAME_CONFIG.PARALLAX.SKY_SPEED * playerY);
    const mountainShiftY = Math.round(resolution * GAME_CONFIG.PARALLAX.MOUNTAIN_SPEED * playerY);
    const cityShiftY = Math.round(resolution * GAME_CONFIG.PARALLAX.CITY_SPEED * playerY);

    const horizon = this.horizonY + Math.max(-90, Math.min(90, skyShiftY));

    // 1. Twilight-to-Sunset Sky Gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizon + 60);
    skyGrad.addColorStop(0.0, PALETTE.DEEP_NIGHT);
    skyGrad.addColorStop(0.32, PALETTE.TWILIGHT_PURPLE);
    skyGrad.addColorStop(0.68, '#7A1C6B');
    skyGrad.addColorStop(0.88, PALETTE.RETRO_MAGENTA);
    skyGrad.addColorStop(1.0, PALETTE.SUNSET_GOLD);

    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    // 2. Twinkling upper-sky stars (slow sky parallax)
    ctx.fillStyle = PALETTE.WHITE;
    const starScroll = player.skyOffset * width;
    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      const sx = ((s.x - starScroll) % width + width) % width;
      const sy = s.y + skyShiftY * 0.25;
      if (sy > 0 && sy < horizon - 40) {
        ctx.globalAlpha = s.alpha;
        ctx.fillRect(sx, sy, s.size, s.size);
      }
    }
    ctx.globalAlpha = 1;

    // 3. Iconic Retro Sliced Sunset Sun
    const sunRadius = Math.round(height * 0.17);
    const sunX = ((width * 0.5 - player.skyOffset * width * 0.65) % width + width) % width;
    const sunY = horizon - sunRadius * 0.35;
    this._drawRetroSun(ctx, sunX, sunY, sunRadius);

    // 4. Far Parallax: Synthwave Mountain Range
    const mountainY = horizon - this.mountainCanvas.height + 36 + Math.max(-70, Math.min(70, mountainShiftY));
    this._drawTiledLayer(ctx, this.mountainCanvas, player.mountainOffset, mountainY);

    // 5. Near Parallax: OutOfOffice City Skyline & Palms
    const cityY = horizon - this.cityCanvas.height + 44 + Math.max(-95, Math.min(95, cityShiftY));
    this._drawTiledLayer(ctx, this.cityCanvas, player.cityOffset, cityY);
  }

  _drawRetroSun(ctx, cx, cy, radius) {
    // Outer sunset glow
    const glow = ctx.createRadialGradient(cx, cy, radius * 0.4, cx, cy, radius * 2.1);
    glow.addColorStop(0, 'rgba(255, 158, 44, 0.45)');
    glow.addColorStop(0.5, 'rgba(255, 46, 136, 0.22)');
    glow.addColorStop(1, 'rgba(255, 46, 136, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Sun body with vertical gold-to-magenta gradient and horizontal scanline slices
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    const sunGrad = ctx.createLinearGradient(cx, cy - radius, cx, cy + radius);
    sunGrad.addColorStop(0.0, '#FFF1A8');
    sunGrad.addColorStop(0.35, PALETTE.SUNSET_GOLD);
    sunGrad.addColorStop(0.75, PALETTE.RETRO_MAGENTA);
    sunGrad.addColorStop(1.0, '#8A155E');

    ctx.fillStyle = sunGrad;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    // Horizontal synthwave cutouts in lower half of sun
    ctx.fillStyle = '#6A195E';
    const sliceCount = 6;
    for (let i = 0; i < sliceCount; i++) {
      const t = i / sliceCount;
      const sliceY = cy + radius * (0.12 + t * 0.82);
      const sliceH = Math.max(2, Math.round(radius * (0.025 + t * 0.065)));
      ctx.fillRect(cx - radius, sliceY, radius * 2, sliceH);
    }

    ctx.restore();
  }

  _drawTiledLayer(ctx, layerCanvas, offset, destY) {
    const w = layerCanvas.width;
    const h = layerCanvas.height;
    const scrollX = Math.floor((((offset % 1) + 1) % 1) * w);

    ctx.drawImage(layerCanvas, -scrollX, destY, w, h);
    if (scrollX > 0) {
      ctx.drawImage(layerCanvas, w - scrollX, destY, w, h);
    }
  }

  _createStars(count) {
    const stars = [];
    // Deterministic pseudo-random stars so layout is consistent
    let seed = 42;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      stars.push({
        x: nextRand() * this.width,
        y: nextRand() * (this.horizonY * 0.72),
        size: nextRand() > 0.8 ? 3 : 2,
        alpha: 0.35 + nextRand() * 0.65,
      });
    }
    return stars;
  }

  _createMountainLayer(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Seamless jagged mountain profile (starts and ends at same Y)
    const points = [
      [0.0, 0.72],
      [0.08, 0.42],
      [0.15, 0.56],
      [0.24, 0.24],
      [0.33, 0.52],
      [0.42, 0.36],
      [0.5, 0.6],
      [0.59, 0.22],
      [0.68, 0.48],
      [0.77, 0.3],
      [0.86, 0.54],
      [0.93, 0.4],
      [1.0, 0.72],
    ];

    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#4E1868');
    grad.addColorStop(0.6, '#2F134F');
    grad.addColorStop(1, '#230F3D');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (const [px, py] of points) {
      ctx.lineTo(px * width, py * height);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    // Subtle sunset ridge glow along mountain peaks
    ctx.strokeStyle = 'rgba(255, 46, 136, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    points.forEach(([px, py], idx) => {
      if (idx === 0) ctx.moveTo(px * width, py * height);
      else ctx.lineTo(px * width, py * height);
    });
    ctx.stroke();

    return canvas;
  }

  _createCityLayer(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Stylized "OutOfOffice" corporate skyline silhouettes
    let x = 0;
    let seed = 1337;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    while (x < width) {
      const buildingW = 36 + Math.floor(nextRand() * 58);
      const clampedW = Math.min(buildingW, width - x);
      const buildingH = 42 + Math.floor(nextRand() * (height * 0.68));
      const topY = height - buildingH;

      // Building silhouette
      ctx.fillStyle = '#1B0E35';
      ctx.fillRect(x, topY, clampedW - 4, buildingH);

      // Neon cyan or magenta rooftop trim on tall towers
      if (buildingH > height * 0.45) {
        ctx.fillStyle = nextRand() > 0.5 ? PALETTE.ELECTRIC_CYAN : PALETTE.RETRO_MAGENTA;
        ctx.fillRect(x, topY, clampedW - 4, 2);
      }

      // Lit office windows (someone is still stuck in a meeting!)
      const cols = Math.floor((clampedW - 12) / 9);
      const rows = Math.floor((buildingH - 18) / 11);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (nextRand() > 0.62) {
            ctx.fillStyle = nextRand() > 0.28 ? 'rgba(0, 212, 255, 0.55)' : 'rgba(255, 158, 44, 0.75)';
            ctx.fillRect(x + 5 + c * 9, topY + 7 + r * 11, 5, 5);
          }
        }
      }

      x += clampedW + Math.floor(nextRand() * 14);
    }

    // Horizon ground strip blend
    ctx.fillStyle = '#2B1B4E';
    ctx.fillRect(0, height - 10, width, 10);

    return canvas;
  }
}
