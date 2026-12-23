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
 * Catálogo de paletas visuais referenciadas por `paletteId` nos JSONs de pista.
 */
export const TRACK_PALETTES = Object.freeze({
  sunset: SUNSET_TRACK_PALETTE,
  serra: SERRA_TRACK_PALETTE,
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
 * Pistas oficiais do O3R em formato puramente declarativo (serializável em JSON),
 * prontas para o futuro Editor Visual de Pistas.
 *
 * Tipos de peça suportados em `segments`:
 *  - { type: 'straight', length: 'SHORT' | 'MEDIUM' | 'LONG' | number }
 *  - { type: 'curve', length, curve: 'EASY' | 'MEDIUM' | 'HARD' | number, hill: 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH' | number, direction: 1 | -1, hillDirection?: 1 | -1 }
 *  - { type: 'hill', length, hill: 'LOW' | 'MEDIUM' | 'HIGH' | number, direction: 1 | -1 }
 *  - { type: 'rollingHills', length, hill: 'LOW' | 'MEDIUM' | 'HIGH' | number }
 *  - { type: 'downhillToEnd', length: number }
 */
export const OFFICIAL_TRACKS = Object.freeze([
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
      // 1. Reta longa de largada & curva suave de aquecimento
      Object.freeze({ type: 'straight', length: 'MEDIUM' }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'EASY', hill: 'NONE', direction: 1 }),
      Object.freeze({ type: 'rollingHills', length: 'SHORT', hill: 'LOW' }),

      // 2. Sequência fluida de retas e curvas moderadas
      Object.freeze({ type: 'straight', length: 'MEDIUM' }),
      Object.freeze({ type: 'curve', length: 'LONG', curve: 'EASY', hill: 'LOW', direction: -1 }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'MEDIUM', hill: 'LOW', direction: 1, hillDirection: -1 }),

      // 3. Colina panorâmica do pôr do sol & reta de alta velocidade
      Object.freeze({ type: 'hill', length: 'MEDIUM', hill: 'MEDIUM', direction: 1 }),
      Object.freeze({ type: 'straight', length: 'LONG' }),

      // 4. S suave & fechamento em descida até a linha de chegada
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'MEDIUM', hill: 'LOW', direction: -1 }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'EASY', hill: 'LOW', direction: 1, hillDirection: -1 }),
      Object.freeze({ type: 'straight', length: 'MEDIUM' }),
      Object.freeze({ type: 'downhillToEnd', length: 140 }),
    ]),
  }),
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
      // 1. Largada curta já entrando na subida da serra
      Object.freeze({ type: 'straight', length: 'SHORT' }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'MEDIUM', hill: 'MEDIUM', direction: 1 }),

      // 2. Sequência técnica de curvas em S fechadas com ganho de elevação
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'HARD', hill: 'HIGH', direction: -1 }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'HARD', hill: 'MEDIUM', direction: 1, hillDirection: -1 }),
      Object.freeze({ type: 'curve', length: 'SHORT', curve: 'HARD', hill: 'MEDIUM', direction: -1 }),

      // 3. Trecho ondulado e subida íngreme da serra
      Object.freeze({ type: 'rollingHills', length: 'SHORT', hill: 'MEDIUM' }),
      Object.freeze({ type: 'hill', length: 'MEDIUM', hill: 'HIGH', direction: 1 }),

      // 4. Chicane rápida de alta montanha + S duplo
      Object.freeze({ type: 'curve', length: 'SHORT', curve: 'HARD', hill: 'LOW', direction: 1, hillDirection: -1 }),
      Object.freeze({ type: 'curve', length: 'SHORT', curve: 'HARD', hill: 'LOW', direction: -1 }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'MEDIUM', hill: 'MEDIUM', direction: 1 }),
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'MEDIUM', hill: 'MEDIUM', direction: -1, hillDirection: -1 }),

      // 5. Descida sinuosa acelerada de volta ao vale
      Object.freeze({ type: 'curve', length: 'MEDIUM', curve: 'MEDIUM', hill: 'HIGH', direction: -1, hillDirection: -1 }),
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
  return OFFICIAL_TRACKS.find((track) => track.id === trackId) || OFFICIAL_TRACKS[0];
}
