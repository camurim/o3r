/**
 * AssetLoader — Carrega sprites individuais de veículos em public/cars/
 * com fallback seguro e logs claros de diagnóstico no console.
 *
 * Convenção esperada:
 *   ./cars/<prefix>_<view>_<turn>.png
 *   - view: 'lf' (looking forward) | 'lb' (looking back)
 *   - turn: 'straight' | 'midleft' | 'hardleft' | 'midright' | 'hardright'
 */

export const VEHICLE_VIEWS = Object.freeze(['lf', 'lb']);
export const VEHICLE_TURN_STATES = Object.freeze([
  'straight',
  'midleft',
  'hardleft',
  'midright',
  'hardright',
]);

export class AssetLoader {
  constructor(basePath = './cars') {
    this.basePath = basePath.replace(/\/+$/, '');
    this.vehicles = new Map();
    this.scenery = new Map();
  }

  /**
   * Carrega automaticamente os 10 sprites de um veículo (2 visões x 5 estados).
   * Não falha caso algum arquivo esteja ausente ou com prefixo divergente.
   *
   * @param {string} prefix - Ex: 'dickbigodista'
   * @param {object} [options]
   * @param {number} [options.maxWidth=680] - Largura máxima para cache otimizado em offscreen canvas
   * @returns {Promise<{ prefix: string, sprites: object, loadedCount: number, totalCount: number, missing: string[] }>}
   */
  async loadVehicleSprites(prefix, { maxWidth = 680 } = {}) {
    const sprites = {
      lf: {},
      lb: {},
    };

    const jobs = [];
    for (const view of VEHICLE_VIEWS) {
      for (const state of VEHICLE_TURN_STATES) {
        const filename = `${prefix}_${view}_${state}.png`;
        const url = `${this.basePath}/${filename}`;
        jobs.push({ view, state, filename, url });
      }
    }

    const results = await Promise.allSettled(
      jobs.map((job) =>
        this._loadImage(job.url).then((img) => ({
          ...job,
          asset: this._optimizeImage(img, maxWidth),
        })),
      ),
    );

    let loadedCount = 0;
    const missing = [];

    results.forEach((result, index) => {
      const job = jobs[index];
      if (result.status === 'fulfilled') {
        sprites[job.view][job.state] = result.value.asset;
        loadedCount += 1;
      } else {
        sprites[job.view][job.state] = null;
        missing.push(job.url);
        console.warn(
          `[AssetLoader] Sprite não encontrado ou falhou ao carregar: "${job.url}". ` +
            `Verifique se o prefixo "${prefix}" e o sufixo "_${job.view}_${job.state}.png" correspondem aos arquivos em public/cars/.`,
        );
      }
    });

    const bundle = {
      prefix,
      sprites,
      loadedCount,
      totalCount: jobs.length,
      missing,
      /**
       * Retorna o sprite solicitado com fallback seguro:
       * 1) view + state exato
       * 2) lf + state (caso _lb_ esteja ausente)
       * 3) view + straight
       * 4) lf + straight
       * 5) null (aciona fallback vetorial no RoadRenderer)
       */
      getSprite: (view = 'lf', state = 'straight') => {
        return (
          sprites[view]?.[state] ||
          sprites.lf?.[state] ||
          sprites[view]?.straight ||
          sprites.lf?.straight ||
          null
        );
      },
    };

    this.vehicles.set(prefix, bundle);

    if (loadedCount === jobs.length) {
      console.info(
        `[AssetLoader] Veículo "${prefix}" pronto: ${loadedCount}/${jobs.length} sprites carregados.`,
      );
    } else if (loadedCount > 0) {
      console.warn(
        `[AssetLoader] Veículo "${prefix}" carregado parcialmente (${loadedCount}/${jobs.length}). ` +
          `Sprites ausentes usarão fallback automático.`,
      );
    } else {
      console.error(
        `[AssetLoader] Nenhum sprite carregado para o prefixo "${prefix}" em "${this.basePath}/". ` +
          `Usando renderização vetorial de fallback.`,
      );
    }

    return bundle;
  }

  getVehicle(prefix) {
    return this.vehicles.get(prefix) || null;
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
   * Reduz imagens ultra-alta resolução (ex: 2720x1530) uma única vez para um
   * offscreen canvas proporcional, mantendo nitidez e garantindo 60fps constantes.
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
