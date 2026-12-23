import { PALETTE } from './theme.js';

/**
 * Catálogo de objetos de pista (cenário, obstáculos e carros rivais).
 * Inspirado no mapeamento SPRITES de road_racing/common.js, porém preparado
 * para imagens individuais em public/assets/.
 *
 * Basta adicionar o arquivo PNG no caminho `src` (dentro de public/assets/)
 * para substituir automaticamente o placeholder geométrico correspondente.
 */

export const SPRITE_REFERENCE_WIDTH = 80;
export const SPRITE_BASE_SCALE = 0.3 * (1 / SPRITE_REFERENCE_WIDTH);

/**
 * Dimensões da grade fixa da spritesheet de personagens em public/cars/<characterId>.png.
 * 3 colunas x 2 linhas = 6 frames de tamanho igual (frameW = img.width / 3, frameH = img.height / 2).
 */
export const CAR_SPRITE_SHEET = Object.freeze({
  COLS: 3,
  ROWS: 2,
});

/**
 * Mapeamento [row, col] para a spritesheet 3x2 dos carros jogáveis.
 *
 * Ordem exata na imagem:
 *   [0, 0] straight + olhando para frente
 *   [0, 1] straight + olhando para trás (quebra da 4ª parede)
 *   [0, 2] left     + olhando para frente
 *   [1, 0] left     + olhando para trás (quebra da 4ª parede)
 *   [1, 1] right    + olhando para frente
 *   [1, 2] right    + olhando para trás (quebra da 4ª parede)
 */
export const CAR_SPRITE_GRID = Object.freeze({
  straight: Object.freeze({
    forward: Object.freeze([0, 0]),
    lookingBack: Object.freeze([0, 1]),
  }),
  left: Object.freeze({
    forward: Object.freeze([0, 2]),
    lookingBack: Object.freeze([1, 0]),
  }),
  right: Object.freeze({
    forward: Object.freeze([1, 1]),
    lookingBack: Object.freeze([1, 2]),
  }),
});

/**
 * Retorna a posição [row, col] na grade 3x2 de acordo com direção e visão.
 *
 * @param {'straight' | 'left' | 'right'} turnState
 * @param {boolean} lookingBack
 * @returns {readonly [number, number]}
 */
export function getCarSpriteCell(turnState = 'straight', lookingBack = false) {
  const entry = CAR_SPRITE_GRID[turnState] || CAR_SPRITE_GRID.straight;
  return lookingBack ? entry.lookingBack : entry.forward;
}

export const SCENERY_SPRITES = Object.freeze({
  // ---------------------------------------------------------------------------
  // Billboards / Placas (public/assets/billboards/)
  // ---------------------------------------------------------------------------
  BILLBOARD_O3R: {
    id: 'BILLBOARD_O3R',
    category: 'billboard',
    src: './assets/billboards/billboard_o3r.png',
    w: 320,
    h: 190,
    collidable: true,
    placeholder: {
      kind: 'billboard',
      bg: PALETTE.TWILIGHT_PURPLE,
      border: PALETTE.RETRO_MAGENTA,
      accent: PALETTE.SUNSET_GOLD,
      title: 'O3R TURBO',
      subtitle: 'OUT OF OFFICE',
    },
  },
  BILLBOARD_MEETING: {
    id: 'BILLBOARD_MEETING',
    category: 'billboard',
    src: './assets/billboards/billboard_meeting.png',
    w: 320,
    h: 190,
    collidable: true,
    placeholder: {
      kind: 'billboard',
      bg: '#1D1138',
      border: PALETTE.ELECTRIC_CYAN,
      accent: PALETTE.RETRO_MAGENTA,
      title: 'NO MEETINGS',
      subtitle: 'ONLY NITRO',
    },
  },
  BILLBOARD_COFFEE: {
    id: 'BILLBOARD_COFFEE',
    category: 'billboard',
    src: './assets/billboards/billboard_coffee.png',
    w: 300,
    h: 180,
    collidable: true,
    placeholder: {
      kind: 'billboard',
      bg: '#2A143D',
      border: PALETTE.SUNSET_GOLD,
      accent: PALETTE.ELECTRIC_CYAN,
      title: 'CAFÉ 24H',
      subtitle: 'TURBO ESPRESSO',
    },
  },
  BILLBOARD_FRIDAY: {
    id: 'BILLBOARD_FRIDAY',
    category: 'billboard',
    src: './assets/billboards/billboard_friday.png',
    w: 300,
    h: 180,
    collidable: true,
    placeholder: {
      kind: 'billboard',
      bg: '#24103B',
      border: PALETTE.ARCADE_RED,
      accent: PALETTE.SUNSET_GOLD,
      title: 'SEXTOU!!',
      subtitle: 'SAÍDA A 500M',
    },
  },

  // ---------------------------------------------------------------------------
  // Árvores e Vegetação (public/assets/vegetation/)
  // ---------------------------------------------------------------------------
  PALM_TREE: {
    id: 'PALM_TREE',
    category: 'vegetation',
    src: './assets/vegetation/palm_tree.png',
    w: 215,
    h: 460,
    collidable: true,
    placeholder: {
      kind: 'palm',
      trunk: '#5E2B6B',
      leaves: PALETTE.RETRO_MAGENTA,
      highlight: PALETTE.SUNSET_GOLD,
    },
  },
  SUNSET_PINE: {
    id: 'SUNSET_PINE',
    category: 'vegetation',
    src: './assets/vegetation/sunset_pine.png',
    w: 240,
    h: 340,
    collidable: true,
    placeholder: {
      kind: 'pine',
      trunk: '#4A1F54',
      leaves: '#5C1B78',
      highlight: PALETTE.ELECTRIC_CYAN,
    },
  },
  NEON_BUSH: {
    id: 'NEON_BUSH',
    category: 'vegetation',
    src: './assets/vegetation/neon_bush.png',
    w: 210,
    h: 140,
    collidable: false,
    placeholder: {
      kind: 'bush',
      body: '#481A66',
      highlight: PALETTE.RETRO_MAGENTA,
    },
  },

  // ---------------------------------------------------------------------------
  // Obstáculos de Acostamento (public/assets/obstacles/)
  // ---------------------------------------------------------------------------
  TRAFFIC_CONE: {
    id: 'TRAFFIC_CONE',
    category: 'obstacle',
    src: './assets/obstacles/traffic_cone.png',
    w: 110,
    h: 130,
    collidable: true,
    placeholder: {
      kind: 'cone',
      body: PALETTE.SUNSET_GOLD,
      stripe: PALETTE.WHITE,
    },
  },
  OFFICE_BARRIER: {
    id: 'OFFICE_BARRIER',
    category: 'obstacle',
    src: './assets/obstacles/office_barrier.png',
    w: 190,
    h: 150,
    collidable: true,
    placeholder: {
      kind: 'barrier',
      body: PALETTE.ARCADE_RED,
      stripe: PALETTE.SUNSET_GOLD,
    },
  },
});

export const RIVAL_SPRITES = Object.freeze({
  // ---------------------------------------------------------------------------
  // Carros Rivais na Pista (public/assets/rivals/)
  // ---------------------------------------------------------------------------
  RIVAL_CYAN: {
    id: 'RIVAL_CYAN',
    category: 'rival',
    src: './assets/rivals/rival_cyan.png',
    w: 84,
    h: 58,
    speedFactor: 0.34,
    placeholder: {
      kind: 'car',
      body: PALETTE.ELECTRIC_CYAN,
      trim: PALETTE.TWILIGHT_PURPLE,
      taillight: PALETTE.ARCADE_RED,
      label: 'RH',
    },
  },
  RIVAL_GOLD: {
    id: 'RIVAL_GOLD',
    category: 'rival',
    src: './assets/rivals/rival_gold.png',
    w: 84,
    h: 58,
    speedFactor: 0.42,
    placeholder: {
      kind: 'car',
      body: PALETTE.SUNSET_GOLD,
      trim: '#24133D',
      taillight: PALETTE.ARCADE_RED,
      label: 'TI',
    },
  },
  RIVAL_MAGENTA: {
    id: 'RIVAL_MAGENTA',
    category: 'rival',
    src: './assets/rivals/rival_magenta.png',
    w: 88,
    h: 62,
    speedFactor: 0.38,
    placeholder: {
      kind: 'car',
      body: PALETTE.RETRO_MAGENTA,
      trim: '#1D0F33',
      taillight: PALETTE.SUNSET_GOLD,
      label: 'CEO',
    },
  },
  RIVAL_VAN: {
    id: 'RIVAL_VAN',
    category: 'rival',
    src: './assets/rivals/rival_van.png',
    w: 104,
    h: 84,
    speedFactor: 0.28,
    placeholder: {
      kind: 'van',
      body: '#E6DCFF',
      trim: PALETTE.ARCADE_RED,
      taillight: PALETTE.ARCADE_RED,
      label: 'VAN',
    },
  },
});

export const SPRITE_GROUPS = Object.freeze({
  BILLBOARDS: [
    SCENERY_SPRITES.BILLBOARD_O3R,
    SCENERY_SPRITES.BILLBOARD_MEETING,
    SCENERY_SPRITES.BILLBOARD_COFFEE,
    SCENERY_SPRITES.BILLBOARD_FRIDAY,
  ],
  PLANTS: [
    SCENERY_SPRITES.PALM_TREE,
    SCENERY_SPRITES.SUNSET_PINE,
    SCENERY_SPRITES.NEON_BUSH,
  ],
  OBSTACLES: [
    SCENERY_SPRITES.TRAFFIC_CONE,
    SCENERY_SPRITES.OFFICE_BARRIER,
  ],
  RIVALS: [
    RIVAL_SPRITES.RIVAL_CYAN,
    RIVAL_SPRITES.RIVAL_GOLD,
    RIVAL_SPRITES.RIVAL_MAGENTA,
    RIVAL_SPRITES.RIVAL_VAN,
  ],
});

export const ALL_TRACK_SPRITES = Object.freeze({
  ...SCENERY_SPRITES,
  ...RIVAL_SPRITES,
});
