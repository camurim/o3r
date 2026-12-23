/**
 * @o3r_retro_arcade Visual Identity Palette & Road Color Schemes
 */
export const PALETTE = Object.freeze({
  SUNSET_GOLD: '#FF9E2C',
  RETRO_MAGENTA: '#FF2E88',
  ELECTRIC_CYAN: '#00D4FF',
  ARCADE_RED: '#D92B3A',
  TWILIGHT_PURPLE: '#2B1B4E',
  DEEP_NIGHT: '#140B29',
  WHITE: '#FFFFFF',
});

export const ROAD_COLORS = Object.freeze({
  FOG: '#3D1556',
  LIGHT: {
    road: '#2B2042',
    grass: '#3B195E',
    rumble: PALETTE.RETRO_MAGENTA,
    lane: PALETTE.ELECTRIC_CYAN,
  },
  DARK: {
    road: '#221836',
    grass: '#2B1B4E',
    rumble: PALETTE.SUNSET_GOLD,
    lane: null,
  },
  START: {
    road: PALETTE.WHITE,
    grass: '#3B195E',
    rumble: PALETTE.ELECTRIC_CYAN,
    lane: PALETTE.ARCADE_RED,
  },
  FINISH: {
    road: PALETTE.DEEP_NIGHT,
    grass: '#2B1B4E',
    rumble: PALETTE.SUNSET_GOLD,
    lane: PALETTE.WHITE,
  },
  CHECKPOINT: {
    road: PALETTE.ELECTRIC_CYAN,
    grass: '#3B195E',
    rumble: PALETTE.SUNSET_GOLD,
    lane: PALETTE.WHITE,
  },
});
