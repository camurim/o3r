import { GAME_CONFIG } from '../config/constants.js';
import { PALETTE } from '../config/theme.js';
import { DEFAULT_TRACK_ID, getTrackById } from '../config/tracks.js';

/**
 * Procedural multi-layer retro parallax renderer.
 * Pre-renders tileable synthwave mountains and OutOfOffice skyline onto offscreen
 * canvases for crisp 60fps scrolling with curves, hill elevation, and per-track palettes.
 */
export class ParallaxBackground {
  constructor(width, height, palette = getTrackById(DEFAULT_TRACK_ID).palette) {
    this.width = width;
    this.height = height;
    this.horizonY = Math.round(height * 0.52);

    this.stars = this._createStars(55);
    this.setPalette(palette);
  }

  /**
   * Atualiza a paleta de cores do céu, sol, montanhas e skyline para a pista ativa.
   */
  setPalette(palette) {
    this.palette = palette || getTrackById(DEFAULT_TRACK_ID).palette;
    this.mountainCanvas = this._createMountainLayer(this.width, Math.round(this.height * 0.36));
    this.cityCanvas = this._createCityLayer(this.width, Math.round(this.height * 0.28));
  }

  render(ctx, player, playerY) {
    const { width, height } = this;
    const resolution = height / 480;

    // Vertical horizon shift on hills (clamped so sky always covers top)
    const skyShiftY = Math.round(resolution * GAME_CONFIG.PARALLAX.SKY_SPEED * playerY);
    const mountainShiftY = Math.round(resolution * GAME_CONFIG.PARALLAX.MOUNTAIN_SPEED * playerY);
    const cityShiftY = Math.round(resolution * GAME_CONFIG.PARALLAX.CITY_SPEED * playerY);

    const horizon = this.horizonY + Math.max(-90, Math.min(90, skyShiftY));

    // 1. Sky Gradient (per-track palette)
    const sky = this.palette.sky;
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizon + 60);
    skyGrad.addColorStop(0.0, sky.top);
    skyGrad.addColorStop(0.32, sky.upper);
    skyGrad.addColorStop(0.68, sky.mid);
    skyGrad.addColorStop(0.88, sky.lower);
    skyGrad.addColorStop(1.0, sky.horizon);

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
    const sun = this.palette.sun;

    // Outer sunset glow
    const glow = ctx.createRadialGradient(cx, cy, radius * 0.4, cx, cy, radius * 2.1);
    glow.addColorStop(0, sun.glowInner);
    glow.addColorStop(0.5, sun.glowMid);
    glow.addColorStop(1, 'rgba(255, 46, 136, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Sun body with vertical gradient and horizontal scanline slices
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    const sunGrad = ctx.createLinearGradient(cx, cy - radius, cx, cy + radius);
    sunGrad.addColorStop(0.0, sun.top);
    sunGrad.addColorStop(0.35, sun.mid);
    sunGrad.addColorStop(0.75, sun.bottom);
    sunGrad.addColorStop(1.0, sun.deep);

    ctx.fillStyle = sunGrad;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    // Horizontal synthwave cutouts in lower half of sun
    ctx.fillStyle = sun.slice;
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

    const mtn = this.palette.mountains;
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, mtn.top);
    grad.addColorStop(0.6, mtn.mid);
    grad.addColorStop(1, mtn.bottom);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (const [px, py] of points) {
      ctx.lineTo(px * width, py * height);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    // Subtle ridge glow along mountain peaks
    ctx.strokeStyle = mtn.ridge;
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

    const city = this.palette.city;
    while (x < width) {
      const buildingW = 36 + Math.floor(nextRand() * 58);
      const clampedW = Math.min(buildingW, width - x);
      const buildingH = 42 + Math.floor(nextRand() * (height * 0.68));
      const topY = height - buildingH;

      // Building silhouette
      ctx.fillStyle = city.building;
      ctx.fillRect(x, topY, clampedW - 4, buildingH);

      // Neon rooftop trim on tall towers
      if (buildingH > height * 0.45) {
        ctx.fillStyle = nextRand() > 0.5 ? city.trimA : city.trimB;
        ctx.fillRect(x, topY, clampedW - 4, 2);
      }

      // Lit office windows (someone is still stuck in a meeting!)
      const cols = Math.floor((clampedW - 12) / 9);
      const rows = Math.floor((buildingH - 18) / 11);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (nextRand() > 0.62) {
            ctx.fillStyle = nextRand() > 0.28 ? city.windowA : city.windowB;
            ctx.fillRect(x + 5 + c * 9, topY + 7 + r * 11, 5, 5);
          }
        }
      }

      x += clampedW + Math.floor(nextRand() * 14);
    }

    // Horizon ground strip blend
    ctx.fillStyle = city.ground;
    ctx.fillRect(0, height - 10, width, 10);

    return canvas;
  }
}
