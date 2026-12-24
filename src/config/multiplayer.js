/**
 * Configuração centralizada do modo 2 Jogadores Locais (Split-Screen Horizontal)
 * do O3R — OutOfOffice Racers.
 *
 * Mantida isolada para facilitar merge em projetos derivados da mesma engine.
 */

export const MULTIPLAYER_ENABLED = true;
export const SPLIT_SCREEN_ORIENTATION = 'horizontal'; // P1 em cima, P2 embaixo
export const MAX_LOCAL_PLAYERS = 2;

/**
 * Mapeamento de teclas por jogador usando `event.code` (diferencia ShiftLeft de ShiftRight).
 *
 * - SOLO (playerCount === 1): P1 aceita tanto WASD quanto Setas + Shift/N + Q/Espaço.
 * - P1 (playerCount === 2):   WASD + ShiftLeft (Nitro) + Q (quebra da quarta parede).
 * - P2 (playerCount === 2):   Setas + ShiftRight/Enter/M (Nitro) + L/P (quebra da quarta parede).
 */
export const PLAYER_CONTROLS = Object.freeze({
  SOLO: Object.freeze({
    accelerate: Object.freeze(['KeyW', 'ArrowUp']),
    brake: Object.freeze(['KeyS', 'ArrowDown']),
    left: Object.freeze(['KeyA', 'ArrowLeft']),
    right: Object.freeze(['KeyD', 'ArrowRight']),
    nitro: Object.freeze(['ShiftLeft', 'ShiftRight', 'KeyN']),
    taunt: Object.freeze(['KeyQ', 'Space']),
  }),
  P1: Object.freeze({
    accelerate: Object.freeze(['KeyW']),
    brake: Object.freeze(['KeyS']),
    left: Object.freeze(['KeyA']),
    right: Object.freeze(['KeyD']),
    nitro: Object.freeze(['ShiftLeft']),
    taunt: Object.freeze(['KeyQ']),
  }),
  P2: Object.freeze({
    accelerate: Object.freeze(['ArrowUp']),
    brake: Object.freeze(['ArrowDown']),
    left: Object.freeze(['ArrowLeft']),
    right: Object.freeze(['ArrowRight']),
    nitro: Object.freeze(['ShiftRight', 'Enter', 'KeyM']),
    taunt: Object.freeze(['KeyL', 'KeyP']),
  }),
});

/**
 * Posições iniciais no grid conforme a quantidade de jogadores locais.
 */
export const PLAYER_GRID_SLOTS = Object.freeze({
  1: Object.freeze([Object.freeze({ startZ: 0, startX: 0 })]),
  2: Object.freeze([
    Object.freeze({ startZ: 0, startX: -0.45 }),
    Object.freeze({ startZ: 0, startX: 0.45 }),
  ]),
});

/**
 * Retorna o mapa de teclas ativo para o jogador `playerIndex` (0 = P1, 1 = P2)
 * dado o total de jogadores locais (`playerCount`).
 *
 * @param {number} playerIndex
 * @param {number} [playerCount=1]
 */
export function getControlsForPlayer(playerIndex, playerCount = 1) {
  if (playerCount <= 1) {
    return PLAYER_CONTROLS.SOLO;
  }
  return playerIndex === 1 ? PLAYER_CONTROLS.P2 : PLAYER_CONTROLS.P1;
}

/**
 * Retorna o slot inicial { startZ, startX } de cada jogador no grid.
 *
 * @param {number} playerIndex
 * @param {number} [playerCount=1]
 */
export function getGridSlotForPlayer(playerIndex, playerCount = 1) {
  const slots = PLAYER_GRID_SLOTS[playerCount] || PLAYER_GRID_SLOTS[1];
  return slots[playerIndex] || slots[0];
}
