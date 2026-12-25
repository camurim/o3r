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

/**
 * Coordenadas relativas (0..1 em porcentagem de destW e destH) das bandas de
 * rodagem dos pneus traseiros visíveis em cada estado (straight, left, right),
 * agrupadas por characterId para facilitar ajuste fino por personagem.
 *
 * Cada item define o retângulo de recorte (clip) da borracha do pneu:
 *   x: posição horizontal inicial (0 = borda esquerda do frame)
 *   y: posição vertical inicial   (0 = topo do frame)
 *   w: largura da banda de rodagem
 *   h: altura da banda de rodagem
 */
export const WHEEL_OFFSETS = Object.freeze({
  dick_bigodista: Object.freeze({
    straight: Object.freeze([
      Object.freeze({ x: 0.122, y: 0.792, w: 0.100, h: 0.098 }), // Pneu traseiro esquerdo
      Object.freeze({ x: 0.778, y: 0.792, w: 0.100, h: 0.098 }), // Pneu traseiro direito
    ]),
    left: Object.freeze([
      Object.freeze({
        x: 0.080,
        y: 0.610,
        w: 0.055,
        h: 0.165,
        emitParticles: false,
        rim: Object.freeze({ cx: 0.088, cy: 0.695, rx: 0.022, ry: 0.068, tilt: -0.06, dir: -1 }),
      }), // Pneu dianteiro esquerdo (exposto na curva)
      Object.freeze({
        x: 0.210,
        y: 0.795,
        w: 0.080,
        h: 0.098,
        rim: Object.freeze({ cx: 0.198, cy: 0.785, rx: 0.028, ry: 0.082, tilt: -0.08, dir: -1 }),
      }), // Pneu traseiro esquerdo (banda + aro giratório)
      Object.freeze({ x: 0.805, y: 0.790, w: 0.108, h: 0.084 }), // Pneu traseiro direito
    ]),
    right: Object.freeze([
      Object.freeze({
        x: 0.865,
        y: 0.610,
        w: 0.055,
        h: 0.165,
        emitParticles: false,
        rim: Object.freeze({ cx: 0.912, cy: 0.695, rx: 0.022, ry: 0.068, tilt: 0.06, dir: 1 }),
      }), // Pneu dianteiro direito (exposto na curva)
      Object.freeze({ x: 0.086, y: 0.790, w: 0.108, h: 0.084 }), // Pneu traseiro esquerdo
      Object.freeze({
        x: 0.710,
        y: 0.795,
        w: 0.080,
        h: 0.098,
        rim: Object.freeze({ cx: 0.802, cy: 0.785, rx: 0.028, ry: 0.082, tilt: 0.08, dir: 1 }),
      }), // Pneu traseiro direito (banda + aro giratório)
    ]),
  }),
  mumu_roncador: Object.freeze({
    straight: Object.freeze([
      Object.freeze({ x: 0.112, y: 0.822, w: 0.104, h: 0.084 }), // Pneu traseiro esquerdo (Versa)
      Object.freeze({ x: 0.784, y: 0.822, w: 0.104, h: 0.084 }), // Pneu traseiro direito (Versa)
    ]),
    left: Object.freeze([
      Object.freeze({
        x: 0.075,
        y: 0.625,
        w: 0.058,
        h: 0.160,
        emitParticles: false,
        rim: Object.freeze({ cx: 0.090, cy: 0.705, rx: 0.024, ry: 0.066, tilt: -0.08, dir: -1 }),
      }), // Pneu dianteiro esquerdo (exposto na curva)
      Object.freeze({
        x: 0.192,
        y: 0.822,
        w: 0.084,
        h: 0.085,
        rim: Object.freeze({ cx: 0.210, cy: 0.775, rx: 0.026, ry: 0.078, tilt: -0.10, dir: -1 }),
      }), // Pneu traseiro esquerdo (banda + aro giratório)
      Object.freeze({ x: 0.786, y: 0.818, w: 0.108, h: 0.068 }), // Pneu traseiro direito
    ]),
    right: Object.freeze([
      Object.freeze({
        x: 0.867,
        y: 0.625,
        w: 0.058,
        h: 0.160,
        emitParticles: false,
        rim: Object.freeze({ cx: 0.910, cy: 0.705, rx: 0.024, ry: 0.066, tilt: 0.08, dir: 1 }),
      }), // Pneu dianteiro direito (exposto na curva)
      Object.freeze({ x: 0.106, y: 0.818, w: 0.108, h: 0.068 }), // Pneu traseiro esquerdo
      Object.freeze({
        x: 0.724,
        y: 0.822,
        w: 0.084,
        h: 0.085,
        rim: Object.freeze({ cx: 0.790, cy: 0.775, rx: 0.026, ry: 0.078, tilt: 0.10, dir: 1 }),
      }), // Pneu traseiro direito (banda + aro giratório)
    ]),
  }),
  momo_rocha: Object.freeze({
    straight: Object.freeze([
      Object.freeze({ x: 0.112, y: 0.818, w: 0.104, h: 0.088 }), // Pneu traseiro esquerdo (Momóvel)
      Object.freeze({ x: 0.784, y: 0.818, w: 0.104, h: 0.088 }), // Pneu traseiro direito (Momóvel)
    ]),
    left: Object.freeze([
      Object.freeze({
        x: 0.088,
        y: 0.625,
        w: 0.055,
        h: 0.155,
        emitParticles: false,
        rim: Object.freeze({ cx: 0.106, cy: 0.700, rx: 0.022, ry: 0.064, tilt: -0.08, dir: -1 }),
      }), // Pneu dianteiro esquerdo (exposto na curva)
      Object.freeze({
        x: 0.194,
        y: 0.820,
        w: 0.082,
        h: 0.088,
        rim: Object.freeze({ cx: 0.214, cy: 0.778, rx: 0.026, ry: 0.078, tilt: -0.10, dir: -1 }),
      }), // Pneu traseiro esquerdo (banda + aro giratório)
      Object.freeze({ x: 0.786, y: 0.815, w: 0.108, h: 0.072 }), // Pneu traseiro direito
    ]),
    right: Object.freeze([
      Object.freeze({
        x: 0.857,
        y: 0.625,
        w: 0.055,
        h: 0.155,
        emitParticles: false,
        rim: Object.freeze({ cx: 0.894, cy: 0.700, rx: 0.022, ry: 0.064, tilt: 0.08, dir: 1 }),
      }), // Pneu dianteiro direito (exposto na curva)
      Object.freeze({ x: 0.104, y: 0.815, w: 0.110, h: 0.072 }), // Pneu traseiro esquerdo
      Object.freeze({
        x: 0.722,
        y: 0.820,
        w: 0.082,
        h: 0.088,
        rim: Object.freeze({ cx: 0.786, cy: 0.778, rx: 0.026, ry: 0.078, tilt: 0.10, dir: 1 }),
      }), // Pneu traseiro direito (banda + aro giratório)
    ]),
  }),
});

/**
 * Retorna a lista de retângulos relativos dos pneus traseiros para o personagem e estado.
 *
 * @param {string} characterId
 * @param {'straight' | 'left' | 'right'} turnState
 */
export function getWheelOffsets(characterId, turnState = 'straight') {
  const byCharacter = WHEEL_OFFSETS[characterId] || WHEEL_OFFSETS.dick_bigodista;
  return byCharacter[turnState] || byCharacter.straight;
}

/**
 * Coordenadas relativas (0..1 em porcentagem de destW e destH) das 4 turbinas
 * para veículos do tipo 'hover' (ex: Papaiver e futuros veículos flutuantes),
 * agrupadas por characterId e estado de direção ('straight' | 'left' | 'right').
 *
 * Cada turbina define:
 *   x, y: posição central da boca da turbina
 *   w:    largura relativa do bocal
 *   h:    comprimento base relativo da chama
 */
const DEFAULT_HOVER_TURBINES = Object.freeze({
  straight: Object.freeze([
    Object.freeze({ x: 0.19, y: 0.80, w: 0.085, h: 0.16 }), // Turbina externa esquerda
    Object.freeze({ x: 0.36, y: 0.83, w: 0.075, h: 0.14 }), // Turbina interna esquerda
    Object.freeze({ x: 0.64, y: 0.83, w: 0.075, h: 0.14 }), // Turbina interna direita
    Object.freeze({ x: 0.81, y: 0.80, w: 0.085, h: 0.16 }), // Turbina externa direita
  ]),
  left: Object.freeze([
    Object.freeze({ x: 0.24, y: 0.81, w: 0.080, h: 0.16 }),
    Object.freeze({ x: 0.40, y: 0.83, w: 0.072, h: 0.14 }),
    Object.freeze({ x: 0.67, y: 0.82, w: 0.072, h: 0.14 }),
    Object.freeze({ x: 0.83, y: 0.79, w: 0.088, h: 0.17 }),
  ]),
  right: Object.freeze([
    Object.freeze({ x: 0.17, y: 0.79, w: 0.088, h: 0.17 }),
    Object.freeze({ x: 0.33, y: 0.82, w: 0.072, h: 0.14 }),
    Object.freeze({ x: 0.60, y: 0.83, w: 0.072, h: 0.14 }),
    Object.freeze({ x: 0.76, y: 0.81, w: 0.080, h: 0.16 }),
  ]),
});

export const TURBINE_OFFSETS = Object.freeze({
  default: DEFAULT_HOVER_TURBINES,
  // Calibrado para public/cars/papaiver.png (Renault Duster Voadora, grade 3x2):
  // Turbinas traseiras têm depth 0.9-1.0 (chamas maiores/mais brilhantes);
  // turbinas dianteiras têm depth 0.35-0.65 (menores e mais sombreadas por perspectiva).
  papaiver: Object.freeze({
    straight: Object.freeze([
      Object.freeze({ x: 0.225, y: 0.84, w: 0.10, h: 0.17, depth: 1.0 }),  // Traseira esquerda
      Object.freeze({ x: 0.775, y: 0.84, w: 0.10, h: 0.17, depth: 1.0 }),  // Traseira direita
      Object.freeze({ x: 0.27, y: 0.80, w: 0.055, h: 0.08, depth: 0.45 }), // Dianteira esquerda (atrás)
      Object.freeze({ x: 0.73, y: 0.80, w: 0.055, h: 0.08, depth: 0.45 }), // Dianteira direita (atrás)
    ]),
    left: Object.freeze([
      Object.freeze({ x: 0.365, y: 0.845, w: 0.105, h: 0.18, depth: 1.0 }), // Traseira esquerda (primeiro plano)
      Object.freeze({ x: 0.825, y: 0.785, w: 0.088, h: 0.15, depth: 0.9 }), // Traseira direita
      Object.freeze({ x: 0.135, y: 0.675, w: 0.075, h: 0.11, depth: 0.65 }), // Dianteira esquerda (visível na curva)
      Object.freeze({ x: 0.69, y: 0.74, w: 0.045, h: 0.07, depth: 0.35 }),  // Dianteira direita (sombreada)
    ]),
    right: Object.freeze([
      Object.freeze({ x: 0.635, y: 0.845, w: 0.105, h: 0.18, depth: 1.0 }), // Traseira direita (primeiro plano)
      Object.freeze({ x: 0.175, y: 0.785, w: 0.088, h: 0.15, depth: 0.9 }), // Traseira esquerda
      Object.freeze({ x: 0.865, y: 0.675, w: 0.075, h: 0.11, depth: 0.65 }), // Dianteira direita (visível na curva)
      Object.freeze({ x: 0.31, y: 0.74, w: 0.045, h: 0.07, depth: 0.35 }),  // Dianteira esquerda (sombreada)
    ]),
  }),
});

/**
 * Retorna as 4 posições relativas de turbinas para veículos voadores ('hover').
 *
 * @param {string} characterId
 * @param {'straight' | 'left' | 'right'} turnState
 */
export function getTurbineOffsets(characterId, turnState = 'straight') {
  const byCharacter = TURBINE_OFFSETS[characterId] || TURBINE_OFFSETS.default;
  return byCharacter[turnState] || byCharacter.straight;
}

/**
 * Estados de expressão facial do piloto na HUD (estilo Doomguy).
 */
export const FACE_STATES = Object.freeze({
  SELECT: 'SELECT',
  NEUTRAL: 'NEUTRAL',
  ANGRY: 'ANGRY',
  LAUGH: 'LAUGH',
  WIN: 'WIN',
  LOSE: 'LOSE',
});

/**
 * Dimensões padrão da grade da spritesheet de rostos em public/faces/<characterId>.png.
 * 3 colunas x 2 linhas (com suporte automático a 3x3 quando a imagem for quadrada).
 */
export const FACE_SPRITE_SHEET = Object.freeze({
  COLS: 3,
  ROWS: 2,
});

/**
 * Mapeamento [row, col] das expressões na spritesheet de rostos:
 *   [0, 0] SELECT  — Rosto sorridente e sarcástico
 *   [0, 1] NEUTRAL — Rosto sorridente e obstinado
 *   [0, 2] ANGRY   — Rosto raivoso (ultrapassado)
 *   [1, 0] LAUGH   — Rosto risonho (ultrapassa rival)
 *   [1, 1] WIN     — Rosto muito animado (vitória)
 *   [1, 2] LOSE    — Rosto triste (derrota)
 */
export const FACE_SPRITE_GRID = Object.freeze({
  [FACE_STATES.SELECT]: Object.freeze([0, 0]),
  [FACE_STATES.NEUTRAL]: Object.freeze([0, 1]),
  [FACE_STATES.ANGRY]: Object.freeze([0, 2]),
  [FACE_STATES.LAUGH]: Object.freeze([1, 0]),
  [FACE_STATES.WIN]: Object.freeze([1, 1]),
  [FACE_STATES.LOSE]: Object.freeze([1, 2]),
});

/**
 * Retorna a célula [row, col] correspondente ao estado de expressão informado.
 *
 * @param {keyof typeof FACE_STATES} state
 * @returns {readonly [number, number]}
 */
export function getFaceSpriteCell(state = FACE_STATES.NEUTRAL) {
  return FACE_SPRITE_GRID[state] || FACE_SPRITE_GRID[FACE_STATES.NEUTRAL];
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

  // ---------------------------------------------------------------------------
  // Itens Coletáveis / Pickups (public/assets/pickups/)
  // ---------------------------------------------------------------------------
  FUEL_CAN: {
    id: 'FUEL_CAN',
    category: 'pickup',
    src: './assets/pickups/fuel_can.png',
    w: 96,
    h: 120,
    collidable: false,
    pickupType: 'fuel',
    fuelAmount: 35,
    placeholder: {
      kind: 'fuel',
      body: PALETTE.ARCADE_RED,
      border: PALETTE.SUNSET_GOLD,
      accent: PALETTE.WHITE,
      label: 'FUEL',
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
