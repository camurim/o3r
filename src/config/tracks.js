import { PALETTE, ROAD_COLORS } from './theme.js';

/**
 * Paleta clássica @o3r_retro_arcade (Pôr do Sol — Rodovia do Expediente).
 */
const SUNSET_TRACK_PALETTE = Object.freeze({
  id: 'sunset',
  label: 'Pôr do Sol Retro',
  sky: Object.freeze({
    top: PALETTE.DEEP_NIGHT,
    upper: PALETTE.TWILIGHT_PURPLE,
    mid: '#7A1C6B',
    lower: PALETTE.RETRO_MAGENTA,
    horizon: PALETTE.SUNSET_GOLD,
  }),
  sun: Object.freeze({
    top: '#FFF1A8',
    mid: PALETTE.SUNSET_GOLD,
    bottom: PALETTE.RETRO_MAGENTA,
    deep: '#8A155E',
    slice: '#6A195E',
    glowInner: 'rgba(255, 158, 44, 0.45)',
    glowMid: 'rgba(255, 46, 136, 0.22)',
  }),
  mountains: Object.freeze({
    top: '#4E1868',
    mid: '#2F134F',
    bottom: '#230F3D',
    ridge: 'rgba(255, 46, 136, 0.55)',
  }),
  city: Object.freeze({
    building: '#1B0E35',
    ground: PALETTE.TWILIGHT_PURPLE,
    trimA: PALETTE.ELECTRIC_CYAN,
    trimB: PALETTE.RETRO_MAGENTA,
    windowA: 'rgba(0, 212, 255, 0.55)',
    windowB: 'rgba(255, 158, 44, 0.75)',
  }),
  fog: ROAD_COLORS.FOG,
  road: ROAD_COLORS,
});

/**
 * Paleta de Praia Tropical (Praia do Atestado).
 */
export const BEACH_TRACK_PALETTE = Object.freeze({
  id: 'BEACH_TRACK_PALETTE',
  label: 'Praia do Atestado',
  sky: Object.freeze({
    top: '#0077B6',
    upper: '#0096C7',
    mid: '#00B4D8',
    lower: '#48CAE4',
    horizon: '#90E0EF',
  }),
  sun: Object.freeze({
    top: '#FFFDF0',
    mid: '#FFE066',
    bottom: '#FFD166',
    deep: '#FF9E2C',
    slice: '#48CAE4',
    glowInner: 'rgba(255, 224, 102, 0.5)',
    glowMid: 'rgba(0, 180, 216, 0.22)',
  }),
  mountains: Object.freeze({
    top: '#0096C7',
    mid: '#0077B6',
    bottom: '#023E8A',
    ridge: 'rgba(144, 224, 239, 0.65)',
  }),
  city: Object.freeze({
    building: '#023E8A',
    ground: '#F4D06F',
    trimA: '#FFD166',
    trimB: '#90E0EF',
    windowA: 'rgba(255, 229, 153, 0.75)',
    windowB: 'rgba(144, 224, 239, 0.7)',
  }),
  fog: '#90E0EF',
  road: Object.freeze({
    FOG: '#90E0EF',
    LIGHT: Object.freeze({
      road: '#5C677D',
      grass: '#FFE599',
      rumble: '#0077B6',
      lane: '#FFD166',
    }),
    DARK: Object.freeze({
      road: '#525C70',
      grass: '#F4D06F',
      rumble: '#FFD166',
      lane: null,
    }),
    START: Object.freeze({
      road: PALETTE.WHITE,
      grass: '#FFE599',
      rumble: '#0077B6',
      lane: PALETTE.ARCADE_RED,
    }),
    FINISH: Object.freeze({
      road: '#1B263B',
      grass: '#F4D06F',
      rumble: '#FFD166',
      lane: PALETTE.WHITE,
    }),
    CHECKPOINT: Object.freeze({
      road: '#00B4D8',
      grass: '#FFE599',
      rumble: '#FFD166',
      lane: PALETTE.WHITE,
    }),
  }),
});

/**
 * Paleta de Deserto / Sertão Escaldante (Sertão da Planilha).
 */
export const DESERT_TRACK_PALETTE = Object.freeze({
  id: 'DESERT_TRACK_PALETTE',
  label: 'Sertão da Planilha',
  sky: Object.freeze({
    top: '#9A3412',
    upper: '#D97706',
    mid: '#FFB703',
    lower: '#FB8500',
    horizon: '#FFD166',
  }),
  sun: Object.freeze({
    top: '#FFFBEB',
    mid: '#FFE066',
    bottom: '#FFB703',
    deep: '#FB8500',
    slice: '#D97706',
    glowInner: 'rgba(255, 183, 3, 0.52)',
    glowMid: 'rgba(251, 133, 0, 0.28)',
  }),
  mountains: Object.freeze({
    top: '#B45309',
    mid: '#8B4513',
    bottom: '#5C3317',
    ridge: 'rgba(255, 183, 3, 0.6)',
  }),
  city: Object.freeze({
    building: '#5C3317',
    ground: '#BC8A5F',
    trimA: '#FFB703',
    trimB: '#E63946',
    windowA: 'rgba(255, 209, 102, 0.72)',
    windowB: 'rgba(244, 241, 222, 0.6)',
  }),
  fog: '#FB8500',
  road: Object.freeze({
    FOG: '#FB8500',
    LIGHT: Object.freeze({
      road: '#6C584C',
      grass: '#D4A373',
      rumble: '#E63946',
      lane: '#F4F1DE',
    }),
    DARK: Object.freeze({
      road: '#5C4B41',
      grass: '#BC8A5F',
      rumble: '#F4F1DE',
      lane: null,
    }),
    START: Object.freeze({
      road: PALETTE.WHITE,
      grass: '#D4A373',
      rumble: '#E63946',
      lane: '#FFB703',
    }),
    FINISH: Object.freeze({
      road: '#2B2118',
      grass: '#BC8A5F',
      rumble: '#F4F1DE',
      lane: PALETTE.WHITE,
    }),
    CHECKPOINT: Object.freeze({
      road: '#FFB703',
      grass: '#D4A373',
      rumble: '#E63946',
      lane: PALETTE.WHITE,
    }),
  }),
});

/**
 * Paleta fria de neblina serrana / neon ciano-ouro (Serra do Café).
 */
const SERRA_TRACK_PALETTE = Object.freeze({
  id: 'serra',
  label: 'Neblina da Serra',
  sky: Object.freeze({
    top: '#071022',
    upper: '#0F2544',
    mid: '#1B4965',
    lower: '#0096B8',
    horizon: '#FFB347',
  }),
  sun: Object.freeze({
    top: '#FFF6D6',
    mid: '#FFD166',
    bottom: '#00D4FF',
    deep: '#0E4D78',
    slice: '#133C55',
    glowInner: 'rgba(0, 212, 255, 0.42)',
    glowMid: 'rgba(255, 158, 44, 0.22)',
  }),
  mountains: Object.freeze({
    top: '#1E4A68',
    mid: '#132E47',
    bottom: '#0B1D30',
    ridge: 'rgba(0, 212, 255, 0.65)',
  }),
  city: Object.freeze({
    building: '#0A1A2E',
    ground: '#10283E',
    trimA: PALETTE.SUNSET_GOLD,
    trimB: PALETTE.ELECTRIC_CYAN,
    windowA: 'rgba(255, 158, 44, 0.72)',
    windowB: 'rgba(0, 212, 255, 0.58)',
  }),
  fog: '#11324B',
  road: Object.freeze({
    FOG: '#11324B',
    LIGHT: Object.freeze({
      road: '#1F2638',
      grass: '#123845',
      rumble: PALETTE.ELECTRIC_CYAN,
      lane: PALETTE.SUNSET_GOLD,
    }),
    DARK: Object.freeze({
      road: '#171D2C',
      grass: '#0D2936',
      rumble: PALETTE.SUNSET_GOLD,
      lane: null,
    }),
    START: Object.freeze({
      road: PALETTE.WHITE,
      grass: '#123845',
      rumble: PALETTE.SUNSET_GOLD,
      lane: PALETTE.ARCADE_RED,
    }),
    FINISH: Object.freeze({
      road: '#0A1020',
      grass: '#0D2936',
      rumble: PALETTE.ELECTRIC_CYAN,
      lane: PALETTE.WHITE,
    }),
    CHECKPOINT: Object.freeze({
      road: PALETTE.SUNSET_GOLD,
      grass: '#123845',
      rumble: PALETTE.ELECTRIC_CYAN,
      lane: PALETTE.WHITE,
    }),
  }),
});

/**
 * Paleta de Selva Úmida / Neon Verde-Limão (Selva do Burnout).
 */
export const JUNGLE_TRACK_PALETTE = Object.freeze({
  id: 'JUNGLE_TRACK_PALETTE',
  label: 'Selva do Burnout',
  sky: Object.freeze({
    top: '#081C15',
    upper: '#1B4332',
    mid: '#2D6A4F',
    lower: '#40916C',
    horizon: '#9EF01A',
  }),
  sun: Object.freeze({
    top: '#F7FFF0',
    mid: '#D9ED92',
    bottom: '#9EF01A',
    deep: '#40916C',
    slice: '#2D6A4F',
    glowInner: 'rgba(158, 240, 26, 0.4)',
    glowMid: 'rgba(64, 145, 108, 0.28)',
  }),
  mountains: Object.freeze({
    top: '#2D6A4F',
    mid: '#1B4332',
    bottom: '#081C15',
    ridge: 'rgba(158, 240, 26, 0.6)',
  }),
  city: Object.freeze({
    building: '#0B241A',
    ground: '#1B4332',
    trimA: '#9EF01A',
    trimB: '#FFD166',
    windowA: 'rgba(158, 240, 26, 0.65)',
    windowB: 'rgba(255, 209, 102, 0.65)',
  }),
  fog: '#40916C',
  road: Object.freeze({
    FOG: '#40916C',
    LIGHT: Object.freeze({
      road: '#495057',
      grass: '#2D6A4F',
      rumble: '#9EF01A',
      lane: '#FFD166',
    }),
    DARK: Object.freeze({
      road: '#343A40',
      grass: '#1B4332',
      rumble: '#FFD166',
      lane: null,
    }),
    START: Object.freeze({
      road: PALETTE.WHITE,
      grass: '#2D6A4F',
      rumble: '#9EF01A',
      lane: PALETTE.ARCADE_RED,
    }),
    FINISH: Object.freeze({
      road: '#161A1D',
      grass: '#1B4332',
      rumble: '#FFD166',
      lane: PALETTE.WHITE,
    }),
    CHECKPOINT: Object.freeze({
      road: '#9EF01A',
      grass: '#2D6A4F',
      rumble: '#FFD166',
      lane: '#161A1D',
    }),
  }),
});

/**
 * Catálogo de paletas visuais referenciadas por `paletteId` nos JSONs de pista.
 */
export const TRACK_PALETTES = Object.freeze({
  sunset: SUNSET_TRACK_PALETTE,
  BEACH_TRACK_PALETTE,
  DESERT_TRACK_PALETTE,
  serra: SERRA_TRACK_PALETTE,
  JUNGLE_TRACK_PALETTE,
});

export const DEFAULT_PALETTE_ID = 'sunset';

/**
 * Resolve o objeto de paleta visual completo a partir de um `paletteId`.
 *
 * @param {string} [paletteId=DEFAULT_PALETTE_ID]
 */
export function getTrackPalette(paletteId = DEFAULT_PALETTE_ID) {
  return TRACK_PALETTES[paletteId] || TRACK_PALETTES[DEFAULT_PALETTE_ID];
}

/**
 * Campeonato Oficial O3R — 5 pistas built-in em ordem progressiva de dificuldade
 * (formato JSON declarativo puro, compatível com buildTrackFromJSON e protegidas no TrackStorage).
 */
export const OFFICIAL_TRACKS = Object.freeze([
  // 1. Rodovia do Expediente (FÁCIL)
  Object.freeze({
    id: 'rodovia_expediente',
    name: 'Rodovia do Expediente',
    difficulty: 'FÁCIL',
    description: 'Retas longas, curvas suaves e colinas moderadas no pôr do sol.',
    laps: 2,
    initialTime: 45,
    rivalCount: 28,
    paletteId: 'sunset',
    isCustom: false,
    previewColors: Object.freeze([PALETTE.TWILIGHT_PURPLE, PALETTE.RETRO_MAGENTA, PALETTE.SUNSET_GOLD]),
    segments: Object.freeze([
      Object.freeze({ type: 'straight', length: 'MEDIUM' }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'EASY', hill: 'NONE', direction: 1 }),
      Object.freeze({ type: 'rollingHills', length: 'SHORT', hill: 'LOW' }),
      Object.freeze({ type: 'straight', length: 'MEDIUM' }),
      Object.freeze({ type: 'curve', length: 'LONG', curve: 'EASY', hill: 'LOW', direction: -1 }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'MEDIUM', hill: 'LOW', direction: 1, hillDirection: -1 }),
      Object.freeze({ type: 'hill', length: 'MEDIUM', hill: 'MEDIUM', direction: 1 }),
      Object.freeze({ type: 'straight', length: 'LONG' }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'MEDIUM', hill: 'LOW', direction: -1 }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'EASY', hill: 'LOW', direction: 1, hillDirection: -1 }),
      Object.freeze({ type: 'straight', length: 'MEDIUM' }),
      Object.freeze({ type: 'downhillToEnd', length: 140 }),
    ]),
  }),

  // 2. Praia do Atestado (MÉDIO)
  Object.freeze({
    id: 'praia_atestado',
    name: 'Praia do Atestado',
    difficulty: 'MÉDIO',
    description: 'Dunas suaves, coqueiros, bolas de praia e curvas abertas na brisa do feriadão.',
    laps: 2,
    initialTime: 45,
    rivalCount: 28,
    paletteId: 'BEACH_TRACK_PALETTE',
    isCustom: false,
    previewColors: Object.freeze(['#00D4FF', '#FFE066', '#FF9E2C']),
    segments: Object.freeze([
      Object.freeze({ type: 'straight', length: 'LONG' }),
      Object.freeze({ type: 'rollingHills', length: 'MEDIUM', hill: 'LOW' }),
      Object.freeze({ type: 'curve', length: 'LONG', curve: 'EASY', hill: 'NONE', direction: 1 }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'MEDIUM', hill: 'LOW', direction: -1 }),
      Object.freeze({ type: 'straight', length: 'MEDIUM' }),
      Object.freeze({ type: 'hill', length: 'MEDIUM', hill: 'MEDIUM', direction: 1 }),
      Object.freeze({ type: 'curve', length: 'LONG', curve: 'EASY', hill: 'LOW', direction: -1 }),
      Object.freeze({ type: 'rollingHills', length: 'LONG', hill: 'LOW' }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'MEDIUM', hill: 'NONE', direction: 1 }),
      Object.freeze({ type: 'curve', length: 'SHORT', curve: 'EASY', hill: 'LOW', direction: -1 }),
      Object.freeze({ type: 'straight', length: 'MEDIUM' }),
      Object.freeze({ type: 'downhillToEnd', length: 120 }),
    ]),
  }),

  // 3. Sertão da Planilha (MÉDIO)
  Object.freeze({
    id: 'sertao_planilha',
    name: 'Sertão da Planilha',
    difficulty: 'MÉDIO',
    description: 'Calor escaldante, cactos, retões poeirentos e curvas traiçoeiras no topo das chapadas.',
    laps: 2,
    initialTime: 42,
    rivalCount: 28,
    paletteId: 'DESERT_TRACK_PALETTE',
    isCustom: false,
    previewColors: Object.freeze(['#FFB703', '#D97706', '#8B4513']),
    segments: Object.freeze([
      Object.freeze({ type: 'straight', length: 'LONG' }),
      Object.freeze({ type: 'hill', length: 'SHORT', hill: 'HIGH', direction: 1 }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'HARD', hill: 'LOW', direction: 1 }),
      Object.freeze({ type: 'straight', length: 'MEDIUM' }),
      Object.freeze({ type: 'rollingHills', length: 'MEDIUM', hill: 'MEDIUM' }),
      Object.freeze({ type: 'curve', length: 'LONG', curve: 'MEDIUM', hill: 'NONE', direction: -1 }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'HARD', hill: 'LOW', direction: -1 }),
      Object.freeze({ type: 'straight', length: 'LONG' }),
      Object.freeze({ type: 'hill', length: 'MEDIUM', hill: 'MEDIUM', direction: -1 }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'MEDIUM', hill: 'LOW', direction: 1 }),
      Object.freeze({ type: 'curve', length: 'SHORT', curve: 'HARD', hill: 'NONE', direction: -1 }),
      Object.freeze({ type: 'straight', length: 'MEDIUM' }),
      Object.freeze({ type: 'downhillToEnd', length: 160 }),
    ]),
  }),

  // 4. Serra do Café (TÉCNICA)
  Object.freeze({
    id: 'serra_do_cafe',
    name: 'Serra do Café',
    difficulty: 'TÉCNICA',
    description: 'Curvas fechadas em S, subidas íngremes e neblina de serra.',
    laps: 2,
    initialTime: 48,
    rivalCount: 30,
    paletteId: 'serra',
    isCustom: false,
    previewColors: Object.freeze(['#0F2544', '#00D4FF', '#FF9E2C']),
    segments: Object.freeze([
      Object.freeze({ type: 'straight', length: 'SHORT' }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'MEDIUM', hill: 'MEDIUM', direction: 1 }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'HARD', hill: 'HIGH', direction: -1 }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'HARD', hill: 'MEDIUM', direction: 1, hillDirection: -1 }),
      Object.freeze({ type: 'curve', length: 'SHORT', curve: 'HARD', hill: 'MEDIUM', direction: -1 }),
      Object.freeze({ type: 'rollingHills', length: 'SHORT', hill: 'MEDIUM' }),
      Object.freeze({ type: 'hill', length: 'MEDIUM', hill: 'HIGH', direction: 1 }),
      Object.freeze({ type: 'curve', length: 'SHORT', curve: 'HARD', hill: 'LOW', direction: 1, hillDirection: -1 }),
      Object.freeze({ type: 'curve', length: 'SHORT', curve: 'HARD', hill: 'LOW', direction: -1 }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'MEDIUM', hill: 'MEDIUM', direction: 1 }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'MEDIUM', hill: 'MEDIUM', direction: -1, hillDirection: -1 }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'MEDIUM', hill: 'HIGH', direction: -1, hillDirection: -1 }),
      Object.freeze({ type: 'straight', length: 'SHORT' }),
      Object.freeze({ type: 'downhillToEnd', length: 160 }),
    ]),
  }),

  // 5. Selva do Burnout (DIFÍCIL)
  Object.freeze({
    id: 'selva_burnout',
    name: 'Selva do Burnout',
    difficulty: 'DIFÍCIL',
    description: 'Mata fechada, neblina úmida e uma sequência implacável de curvas em S e morros.',
    laps: 3,
    initialTime: 45,
    rivalCount: 30,
    paletteId: 'JUNGLE_TRACK_PALETTE',
    isCustom: false,
    previewColors: Object.freeze(['#1B4332', '#40916C', '#9EF01A']),
    segments: Object.freeze([
      Object.freeze({ type: 'straight', length: 'SHORT' }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'HARD', hill: 'MEDIUM', direction: 1 }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'HARD', hill: 'HIGH', direction: -1 }),
      Object.freeze({ type: 'rollingHills', length: 'MEDIUM', hill: 'HIGH' }),
      Object.freeze({ type: 'curve', length: 'SHORT', curve: 'HARD', hill: 'MEDIUM', direction: 1, hillDirection: -1 }),
      Object.freeze({ type: 'curve', length: 'SHORT', curve: 'HARD', hill: 'MEDIUM', direction: -1 }),
      Object.freeze({ type: 'hill', length: 'MEDIUM', hill: 'HIGH', direction: 1 }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'HARD', hill: 'LOW', direction: 1, hillDirection: -1 }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'HARD', hill: 'MEDIUM', direction: -1 }),
      Object.freeze({ type: 'curve', length: 'SHORT', curve: 'HARD', hill: 'LOW', direction: 1 }),
      Object.freeze({ type: 'hill', length: 'SHORT', hill: 'HIGH', direction: -1 }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'MEDIUM', hill: 'LOW', direction: -1 }),
      Object.freeze({ type: 'straight', length: 'SHORT' }),
      Object.freeze({ type: 'downhillToEnd', length: 160 }),
    ]),
  }),
]);

// Alias mantido para compatibilidade com importações existentes
export const TRACKS = OFFICIAL_TRACKS;
export const DEFAULT_TRACK_ID = 'rodovia_expediente';

/**
 * Retorna uma pista oficial pelo id (com fallback para a pista padrão).
 * Para incluir pistas customizadas do usuário, utilize TrackStorage.getById().
 *
 * @param {string} trackId
 */
export function getTrackById(trackId = DEFAULT_TRACK_ID) {
  const normalizedId = trackId === 'serra_cafe' ? 'serra_do_cafe' : trackId;
  return OFFICIAL_TRACKS.find((track) => track.id === normalizedId) || OFFICIAL_TRACKS[0];
}
