import { PALETTE } from './theme.js';

/**
 * Identificador padrão do jogador no ReactionManager.
 */
export const PLAYER_REACTION_ID = 'player';

/**
 * Animações suportadas pelo renderizador de sinais no Canvas.
 */
export const REACTION_ANIMATIONS = Object.freeze({
  PULSE: 'pulse',
  BOUNCE: 'bounce',
  SHAKE: 'shake',
  FLOAT_UP: 'float_up',
});

/**
 * Registro central de sinais / reações visuais flutuantes (@o3r_retro_arcade).
 *
 * Propriedades suportadas por cada definição:
 * - id:              string única
 * - kind:            'symbol' | 'emoji' | 'sprite'
 * - content:         string (texto/emoji), função draw(ctx, size, def), ou objeto sprite
 * - color:           cor principal do símbolo/texto
 * - glowColor:       cor do brilho neon opcional
 * - strokeColor:     cor do contorno escuro para contraste arcade
 * - bgBubble:        se exibe um balão/emblema retrô atrás do sinal
 * - bubbleBg:        cor de fundo do balão (quando bgBubble = true)
 * - bubbleBorder:    cor da borda do balão (quando bgBubble = true)
 * - animation:       'pulse' | 'bounce' | 'shake' | 'float_up'
 * - defaultDuration: duração em segundos (null ou 0 = persistente até ser desligado)
 * - priority:        maior prioridade vence quando múltiplos sinais estão ativos
 */
export const REACTION_TYPES = Object.freeze({
  LOW_FUEL: Object.freeze({
    id: 'LOW_FUEL',
    kind: 'symbol',
    content: '!',
    color: '#FFD60A',
    glowColor: PALETTE.SUNSET_GOLD,
    strokeColor: PALETTE.DEEP_NIGHT,
    bgBubble: true,
    bubbleBg: 'rgba(43, 27, 78, 0.9)',
    bubbleBorder: PALETTE.ARCADE_RED,
    animation: REACTION_ANIMATIONS.PULSE,
    defaultDuration: null,
    priority: 90,
  }),

  /* -------------------------------------------------------------------------
   * Modelos prontos para futuras expansões (basta descomentar para ativar):
   *
   * HAPPY: Object.freeze({
   *   id: 'HAPPY',
   *   kind: 'emoji',
   *   content: '😄',
   *   color: PALETTE.SUNSET_GOLD,
   *   glowColor: PALETTE.ELECTRIC_CYAN,
   *   strokeColor: PALETTE.DEEP_NIGHT,
   *   bgBubble: true,
   *   bubbleBg: 'rgba(43, 27, 78, 0.88)',
   *   bubbleBorder: PALETTE.ELECTRIC_CYAN,
   *   animation: REACTION_ANIMATIONS.BOUNCE,
   *   defaultDuration: 1.6,
   *   priority: 50,
   * }),
   *
   * HEART: Object.freeze({
   *   id: 'HEART',
   *   kind: 'emoji',
   *   content: '❤️',
   *   color: PALETTE.RETRO_MAGENTA,
   *   glowColor: PALETTE.RETRO_MAGENTA,
   *   strokeColor: PALETTE.DEEP_NIGHT,
   *   bgBubble: false,
   *   animation: REACTION_ANIMATIONS.FLOAT_UP,
   *   defaultDuration: 1.4,
   *   priority: 40,
   * }),
   * ------------------------------------------------------------------------- */
});

export function getReactionDefinition(reactionId) {
  return REACTION_TYPES[reactionId] || null;
}
