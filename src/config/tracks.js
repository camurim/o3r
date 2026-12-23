import { PALETTE, ROAD_COLORS } from './theme.js';

/**
 * Paleta clássica @o3r_retro_arcade (Pôr do Sol — Rodovia do Expediente).
 */
const SUNSET_TRACK_PALETTE = Object.freeze({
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
 * Registro centralizado de pistas do O3R — OutOfOffice Racers.
 *
 * Cada pista define:
 *  - id, name, difficulty, description, laps, initialTime, rivalCount
 *  - previewColors: gradiente resumido para exibição no seletor
 *  - palette: cores do céu, sol, montanhas, cidade, neblina e pista
 *  - segmentsBuilder(builder, presets): gera a geometria pseudo-3D da pista
 */
export const TRACKS = Object.freeze([
  Object.freeze({
    id: 'rodovia_expediente',
    name: 'Rodovia do Expediente',
    difficulty: 'FÁCIL',
    description: 'Retas longas, curvas suaves e colinas moderadas no pôr do sol.',
    laps: 2,
    initialTime: 45,
    rivalCount: 28,
    previewColors: Object.freeze([PALETTE.TWILIGHT_PURPLE, PALETTE.RETRO_MAGENTA, PALETTE.SUNSET_GOLD]),
    palette: SUNSET_TRACK_PALETTE,
    segmentsBuilder(builder, { LENGTH, CURVE, HILL }) {
      // 1. Reta longa de largada & curva suave de aquecimento
      builder.addStraight(LENGTH.MEDIUM);
      builder.addCurve(LENGTH.MEDIUM, CURVE.EASY, HILL.NONE);
      builder.addLowRollingHills(LENGTH.SHORT, HILL.LOW);

      // 2. Sequência fluida de retas e curvas moderadas
      builder.addStraight(LENGTH.MEDIUM);
      builder.addCurve(LENGTH.LONG, -CURVE.EASY, HILL.LOW);
      builder.addCurve(LENGTH.MEDIUM, CURVE.MEDIUM, -HILL.LOW);

      // 3. Colina panorâmica do pôr do sol & reta de alta velocidade
      builder.addHill(LENGTH.MEDIUM, HILL.MEDIUM);
      builder.addStraight(LENGTH.LONG);

      // 4. S suave & fechamento em descida até a linha de chegada
      builder.addCurve(LENGTH.MEDIUM, -CURVE.MEDIUM, HILL.LOW);
      builder.addCurve(LENGTH.MEDIUM, CURVE.EASY, -HILL.LOW);
      builder.addStraight(LENGTH.MEDIUM);
      builder.addDownhillToEnd(140);
    },
  }),
  Object.freeze({
    id: 'serra_do_cafe',
    name: 'Serra do Café',
    difficulty: 'TÉCNICA',
    description: 'Curvas fechadas em S, subidas íngremes e neblina de serra.',
    laps: 2,
    initialTime: 48,
    rivalCount: 30,
    previewColors: Object.freeze(['#0F2544', '#00D4FF', '#FF9E2C']),
    palette: SERRA_TRACK_PALETTE,
    segmentsBuilder(builder, { LENGTH, CURVE, HILL }) {
      // 1. Largada curta já entrando na subida da serra
      builder.addStraight(LENGTH.SHORT);
      builder.addCurve(LENGTH.MEDIUM, CURVE.MEDIUM, HILL.MEDIUM);

      // 2. Sequência técnica de curvas em S fechadas com ganho de elevação
      builder.addRoad(LENGTH.SHORT, LENGTH.MEDIUM, LENGTH.SHORT, -CURVE.HARD, HILL.HIGH);
      builder.addRoad(LENGTH.SHORT, LENGTH.MEDIUM, LENGTH.SHORT, CURVE.HARD, -HILL.MEDIUM);
      builder.addRoad(LENGTH.SHORT, LENGTH.SHORT, LENGTH.SHORT, -CURVE.HARD, HILL.MEDIUM);

      // 3. Trecho de lombadas e subida íngreme da serra
      builder.addBumps();
      builder.addHill(LENGTH.MEDIUM, HILL.HIGH);

      // 4. Chicane rápida de alta montanha + S duplo
      builder.addCurve(LENGTH.SHORT, CURVE.HARD, -HILL.LOW);
      builder.addCurve(LENGTH.SHORT, -CURVE.HARD, HILL.LOW);
      builder.addSCurves();

      // 5. Descida sinuosa acelerada de volta ao vale
      builder.addCurve(LENGTH.MEDIUM, -CURVE.MEDIUM, -HILL.HIGH);
      builder.addStraight(LENGTH.SHORT);
      builder.addDownhillToEnd(160);
    },
  }),
]);

export const DEFAULT_TRACK_ID = 'rodovia_expediente';

/**
 * Retorna a definição de pista pelo id (com fallback para a pista padrão).
 *
 * @param {string} trackId
 */
export function getTrackById(trackId = DEFAULT_TRACK_ID) {
  return TRACKS.find((track) => track.id === trackId) || TRACKS[0];
}
