import {
  CAR_SPRITE_SHEET,
  FACE_SPRITE_SHEET,
  FACE_STATES,
  getCarSpriteCell,
  getFaceSpriteCell,
} from '../config/sprites.js';

/**
 * AssetLoader — Carrega spritesheets de personagens em public/cars/<characterId>.png
 * e public/faces/<characterId>.png, além do catálogo de cenário/rivais em public/assets/,
 * com cache otimizado em offscreen canvas e fallback seguro.
 */
export class AssetLoader {
  constructor(basePath = './cars', facesBasePath = './faces') {
    this.basePath = basePath.replace(/\/+$/, '');
    this.facesBasePath = facesBasePath.replace(/\/+$/, '');
    this.vehicles = new Map();
    this.faces = new Map();
    this.scenery = new Map();
  }

  /**
   * Carrega a spritesheet única (3 colunas x 2 linhas) de um personagem.
   *
   * Convenção esperada:
   *   ./cars/<characterId>.png  (ex: ./cars/dick_bigodista.png)
   *
   * @param {string} characterId - Identificador do personagem (ex: 'dick_bigodista')
   * @param {object} [options]
   * @param {number} [options.maxWidth=1920] - Largura máxima da spritesheet inteira (640px/frame em 3 colunas)
   * @returns {Promise<{
   *   characterId: string,
   *   url: string,
   *   image: HTMLImageElement | HTMLCanvasElement | null,
   *   cols: number,
   *   rows: number,
   *   loaded: boolean,
   *   getFrameRect: (turnState?: string, lookingBack?: boolean) => object | null
   * }>}
   */
  async loadCharacterSpriteSheet(characterId, { maxWidth = 1920, src = null } = {}) {
    if (this.vehicles.has(characterId)) {
      return this.vehicles.get(characterId);
    }

    const url = src || `${this.basePath}/${characterId}.png`;
    let image = null;

    try {
      const rawImg = await this._loadImage(url);
      image = this._optimizeImage(rawImg, maxWidth);
      console.info(
        `[AssetLoader] Spritesheet do personagem "${characterId}" carregada (${image.width}x${image.height}).`,
      );
    } catch {
      console.warn(
        `[AssetLoader] Spritesheet não encontrada ou falhou ao carregar: "${url}". ` +
          `Usando renderização vetorial de fallback.`,
      );
    }

    const cols = CAR_SPRITE_SHEET.COLS;
    const rows = CAR_SPRITE_SHEET.ROWS;
    const bottomPadRatios = image ? this._measureCellBottomPads(image, cols, rows) : null;

    const bundle = {
      characterId,
      url,
      image,
      cols,
      rows,
      loaded: Boolean(image),
      getFrameRect: (turnState = 'straight', lookingBack = false) => {
        if (!image) return null;
        const imgW = image.width || image.naturalWidth;
        const imgH = image.height || image.naturalHeight;
        const frameW = imgW / cols;
        const frameH = imgH / rows;
        const [row, col] = getCarSpriteCell(turnState, lookingBack);
        const bottomPadRatio = bottomPadRatios?.[row]?.[col] ?? 0;

        return {
          image,
          sx: col * frameW,
          sy: row * frameH,
          sw: frameW,
          sh: frameH,
          row,
          col,
          bottomPadRatio,
        };
      },
    };

    this.vehicles.set(characterId, bundle);
    return bundle;
  }

  getCharacter(characterId) {
    return this.vehicles.get(characterId) || null;
  }

  /**
   * Carrega a spritesheet de rostos/expressões do personagem em public/faces/<characterId>.png.
   *
   * Suporta a grade padrão 3x2 (frameW = img.width / 3, frameH = img.height / 2) e
   * detecta automaticamente imagens quadradas 3x3 (ex: 2048x2048) preservando os
   * índices [0,0]..[1,2] sem cortar os retratos.
   *
   * @param {string} characterId - Ex: 'dick_bigodista'
   * @param {object} [options]
   * @param {number} [options.maxWidth=960]
   * @param {number} [options.cols=FACE_SPRITE_SHEET.COLS]
   * @param {number | null} [options.rows=null]
   */
  async loadFaceSpriteSheet(
    characterId,
    { maxWidth = 960, cols = FACE_SPRITE_SHEET.COLS, rows = null, src = null } = {},
  ) {
    if (this.faces.has(characterId)) {
      return this.faces.get(characterId);
    }

    const url = src || `${this.facesBasePath}/${characterId}.png`;
    let image = null;
    let resolvedRows = rows || FACE_SPRITE_SHEET.ROWS;

    try {
      const rawImg = await this._loadImage(url);
      if (!rows) {
        const aspect = rawImg.naturalWidth / rawImg.naturalHeight;
        // Imagem quadrada (~1:1) com 3 colunas indica grade 3x3; retangular (~3:2) indica 3x2
        resolvedRows = aspect < 1.2 ? 3 : FACE_SPRITE_SHEET.ROWS;
      }
      image = this._optimizeImage(rawImg, maxWidth);
      console.info(
        `[AssetLoader] Spritesheet de rostos "${characterId}" carregada ` +
          `(${image.width}x${image.height}, grade ${cols}x${resolvedRows}).`,
      );
    } catch {
      console.warn(
        `[AssetLoader] Spritesheet de rostos não encontrada ou falhou ao carregar: "${url}".`,
      );
    }

    const bundle = {
      characterId,
      url,
      image,
      cols,
      rows: resolvedRows,
      loaded: Boolean(image),
      getFrameRect: (state = FACE_STATES.NEUTRAL) => {
        if (!image) return null;
        const imgW = image.width || image.naturalWidth;
        const imgH = image.height || image.naturalHeight;
        const frameW = imgW / cols;
        const frameH = imgH / resolvedRows;
        const [row, col] = getFaceSpriteCell(state);

        return {
          image,
          sx: col * frameW,
          sy: row * frameH,
          sw: frameW,
          sh: frameH,
          row,
          col,
        };
      },
    };

    this.faces.set(characterId, bundle);
    return bundle;
  }

  getFace(characterId) {
    return this.faces.get(characterId) || null;
  }

  /**
   * Carrega em paralelo o carro (public/cars/<characterId>.png) e os rostos
   * (public/faces/<characterId>.png) de um personagem (aceita id ou objeto de CHARACTERS).
   *
   * @param {string | { id: string, carSpritePath?: string, faceSpritePath?: string }} characterOrId
   */
  async loadCharacterAssets(characterOrId) {
    const isObj = characterOrId && typeof characterOrId === 'object';
    const characterId = isObj ? characterOrId.id : characterOrId;
    const carSrc = isObj ? characterOrId.carSpritePath : null;
    const faceSrc = isObj ? characterOrId.faceSpritePath : null;

    const [vehicle, face] = await Promise.all([
      this.loadCharacterSpriteSheet(characterId, { src: carSrc }),
      this.loadFaceSpriteSheet(characterId, { src: faceSrc }),
    ]);
    return { characterId, vehicle, face };
  }

  /**
   * Pré-carrega carro e rostos de múltiplos personagens em paralelo para troca instantânea.
   *
   * @param {Array<string | { id: string, carSpritePath?: string, faceSpritePath?: string }>} characters
   */
  async preloadCharacters(characters) {
    return Promise.all(characters.map((char) => this.loadCharacterAssets(char)));
  }

  /**
   * Carrega o catálogo de cenário, obstáculos e carros rivais em public/assets/.
   * Arquivos ainda não adicionados permanecem como null para ativar placeholders geométricos.
   *
   * @param {Record<string, { id: string, src: string }>} catalog
   * @param {object} [options]
   * @param {number} [options.maxWidth=512]
   */
  async loadSceneryCatalog(catalog, { maxWidth = 512 } = {}) {
    const entries = Object.values(catalog);
    const results = await Promise.allSettled(
      entries.map((def) =>
        this._loadImage(def.src).then((img) => ({
          id: def.id,
          asset: this._optimizeImage(img, maxWidth),
        })),
      ),
    );

    let loaded = 0;
    const pending = [];

    results.forEach((result, idx) => {
      const def = entries[idx];
      if (result.status === 'fulfilled') {
        this.scenery.set(def.id, result.value.asset);
        loaded += 1;
      } else {
        this.scenery.set(def.id, null);
        pending.push(def.src);
      }
    });

    if (loaded === entries.length) {
      console.info(`[AssetLoader] Cenário e rivais prontos: ${loaded}/${entries.length} imagens carregadas.`);
    } else {
      console.info(
        `[AssetLoader] Cenário/rivais: ${loaded}/${entries.length} imagens customizadas carregadas; ` +
          `${pending.length} usando placeholders geométricos @o3r_retro_arcade.`,
      );
    }

    return {
      loaded,
      total: entries.length,
      pending,
      getImage: (id) => this.scenery.get(id) || null,
    };
  }

  _loadImage(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Falha ao carregar imagem: ${url}`));
      img.src = url;
    });
  }

  /**
   * Mede a proporção de margem transparente inferior (abaixo dos pneus) em cada
   * célula da spritesheet, permitindo assentar o veículo exatamente sobre a pista
   * e a sombra de contato mesmo quando há padding vertical na grade.
   */
  _measureCellBottomPads(source, cols, rows) {
    try {
      const w = source.width || source.naturalWidth;
      const h = source.height || source.naturalHeight;
      let ctx;

      if (typeof HTMLCanvasElement !== 'undefined' && source instanceof HTMLCanvasElement) {
        ctx = source.getContext('2d', { willReadFrequently: true });
      } else {
        const tmp = document.createElement('canvas');
        tmp.width = w;
        tmp.height = h;
        ctx = tmp.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(source, 0, 0, w, h);
      }

      const cellW = Math.floor(w / cols);
      const cellH = Math.floor(h / rows);
      const minSolidPixels = Math.max(4, Math.round(cellW * 0.015));
      const ratios = [];

      for (let r = 0; r < rows; r++) {
        const rowRatios = [];
        for (let c = 0; c < cols; c++) {
          const data = ctx.getImageData(c * cellW, r * cellH, cellW, cellH).data;
          let lastSolidRow = cellH;

          for (let y = cellH - 1; y >= 0; y--) {
            let solidCount = 0;
            const rowOffset = y * cellW * 4;
            for (let x = 0; x < cellW; x++) {
              if (data[rowOffset + x * 4 + 3] >= 64) {
                solidCount += 1;
                if (solidCount >= minSolidPixels) break;
              }
            }
            if (solidCount >= minSolidPixels) {
              lastSolidRow = y + 1;
              break;
            }
          }

          const bottomPad = Math.max(0, cellH - lastSolidRow);
          rowRatios.push(bottomPad / cellH);
        }
        ratios.push(rowRatios);
      }

      return ratios;
    } catch {
      return null;
    }
  }

  /**
   * Reduz imagens ultra-alta resolução uma única vez para um offscreen canvas
   * proporcional, mantendo nitidez e garantindo 60fps constantes.
   */
  _optimizeImage(img, maxWidth) {
    if (!maxWidth || img.naturalWidth <= maxWidth) {
      return img;
    }

    const scale = maxWidth / img.naturalWidth;
    const targetW = Math.round(img.naturalWidth * scale);
    const targetH = Math.round(img.naturalHeight * scale);

    const offscreen = document.createElement('canvas');
    offscreen.width = targetW;
    offscreen.height = targetH;

    const ctx = offscreen.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    return offscreen;
  }
}
