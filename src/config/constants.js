/**
 * Core simulation, camera, road, and arcade physics constants.
 * Derived and modernized from road_racing/index.html.
 */
/* global __O3R_DEBUG__ */
export const IS_DEBUG_BUILD = __O3R_DEBUG__;

export const GAME_CONFIG = Object.freeze({
  APP_ID: 'dev.carlosamorim.o3r',
  FPS: 60,
  STEP: 1 / 60,
  CANVAS_WIDTH: 1280,
  CANVAS_HEIGHT: 720,

  // Road geometry
  ROAD_WIDTH: 2000,
  SEGMENT_LENGTH: 200,
  RUMBLE_LENGTH: 3,
  LANES: 3,

  // Camera & projection
  FIELD_OF_VIEW: 100,
  CAMERA_HEIGHT: 1000,
  DRAW_DISTANCE: 300,
  FOG_DENSITY: 5,

  // Parallax scroll speeds
  PARALLAX: {
    SKY_SPEED: 0.0008,
    MOUNTAIN_SPEED: 0.0018,
    CITY_SPEED: 0.0032,
  },
});

export const CAMERA_DEPTH = 1 / Math.tan(((GAME_CONFIG.FIELD_OF_VIEW / 2) * Math.PI) / 180);
export const PLAYER_Z = GAME_CONFIG.CAMERA_HEIGHT * CAMERA_DEPTH;
export const MAX_SPEED = GAME_CONFIG.SEGMENT_LENGTH / GAME_CONFIG.STEP; // 12,000 world units/s

export const PHYSICS = Object.freeze({
  MAX_SPEED,
  MAX_DISPLAY_KMH: 240,
  ACCEL: MAX_SPEED / 5,
  BREAKING: -MAX_SPEED,
  DECEL: -MAX_SPEED / 5,
  OFF_ROAD_DECEL: -MAX_SPEED / 2,
  OFF_ROAD_LIMIT: MAX_SPEED / 4,
  CENTRIFUGAL: 0.3,
  STEER_SPEED: 2.1,
  MAX_LATERAL_X: 2.4,
});
