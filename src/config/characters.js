import { FACE_SPRITE_SHEET, FACE_STATES, getFaceSpriteCell } from './sprites.js';

export const VEHICLE_TYPES = Object.freeze({
  WHEELED: 'wheeled',
  HOVER: 'hover',
});

export const DEFAULT_VISUAL_CONFIG = Object.freeze({
  [VEHICLE_TYPES.WHEELED]: Object.freeze({
    bounceScale: 1.0,
  }),
  [VEHICLE_TYPES.HOVER]: Object.freeze({
    hoverHeight: 18,
    hoverBobAmplitude: 5,
    hoverBobSpeed: 3.5,
    shadowScale: 0.85,
    shadowAlpha: 0.35,
  }),
});

/**
 * Registro centralizado de personagens jogáveis do O3R — OutOfOffice Racers.
 *
 * Convenção de assets (grade fixa 3x2):
 *   - Carro:  public/cars/<id>.png  (servido em ./cars/<id>.png)
 *   - Rostos: public/faces/<id>.png (servido em ./faces/<id>.png)
 */
export const CHARACTERS = Object.freeze([
  Object.freeze({
    id: 'dick_bigodista',
    name: 'Dick Bigodista',
    carName: 'Uno Máquina do Mal',
    subtitle: 'Uno Máquina do Mal',
    carSpritePath: './cars/dick_bigodista.png',
    faceSpritePath: './faces/dick_bigodista.png',
    vehicleType: VEHICLE_TYPES.WHEELED,
    visualConfig: Object.freeze({ bounceScale: 1.0 }),
    available: true,
    accentColor: '#FF9E2C',
    quotes: Object.freeze([
      'Depois daqui, são 30 dias úteis de férias!',
      'Meu Uno EP nem precisa de nitro!',
      'Homi por amor de Desus!',
      'Há controvérsias!',
      'Vocês almoçam ceno, né?!?',
    ]),
  }),
  Object.freeze({
    id: 'mumu_roncador',
    name: 'Mumú Roncador',
    carName: 'Durepox',
    subtitle: 'Durepox',
    carSpritePath: './cars/mumu_roncador.png',
    faceSpritePath: './faces/mumu_roncador.png',
    vehicleType: VEHICLE_TYPES.WHEELED,
    visualConfig: Object.freeze({ bounceScale: 1.0 }),
    available: true,
    accentColor: '#00D4FF',
    quotes: Object.freeze([
      'Zzz... ops, acordei na curva!',
      'Sai da frente que eu tô com sono!',
      'Meu Versa não dorme no ponto!',
      'Só mais cinco minutinhos... a 200 km/h!',
      'O castor tá no copiloto, pode confiar!',
      'Deixa eu chegar em casa pra tirar um cochilo!',
      'Pisei no acelerador achando que era o soneca!',
    ]),
  }),
  Object.freeze({
    id: 'momo_rocha',
    name: 'Momó Rocha',
    carName: 'Momóvel',
    subtitle: 'Momóvel',
    carSpritePath: './cars/momo_rocha.png',
    faceSpritePath: './faces/momo_rocha.png',
    vehicleType: VEHICLE_TYPES.WHEELED,
    visualConfig: Object.freeze({ bounceScale: 1.0 }),
    available: true,
    accentColor: '#FF2E88',
    quotes: Object.freeze([
      'Aguenta firme, que eu vou de ré!',
      'Isso é um masca!',
      'Masca fima!',
      'Cara de bunda amassada e arrombada!',
      'Na dúvida, resolve no tacape... e no acelerador!',
      'Milker man!',
      'Bati o ponto com a clava e vim acelerar!',
    ]),
  }),
  Object.freeze({
    id: 'papaiver',
    name: 'Papaiver',
    carName: 'Duster Voadora',
    subtitle: 'Duster Voadora',
    carSpritePath: './cars/papaiver.png',
    faceSpritePath: './faces/papaiver.png',
    vehicleType: VEHICLE_TYPES.HOVER,
    visualConfig: Object.freeze({
      hoverHeight: 20,
      hoverBobAmplitude: 6,
      hoverBobSpeed: 3.2,
      shadowScale: 0.85,
      shadowAlpha: 0.32,
    }),
    available: true,
    accentColor: '#00D4FF',
    quotes: Object.freeze([
      'Quem precisa de pneu quando se tem um clipe e uma turbina?!',
      'Calma que eu acabei de ajustar o fluxo com fita isolante!',
      'Cuidado embaixo que eu vou decolar!',
      'Engenharia de garagem na veia!',
      'Fiz essa turbina com um grampeador e dois cafés!',
      'Pista esburacada? Problema de quem anda no chão!',
    ]),
  }),
]);

export const DEFAULT_CHARACTER_ID = 'dick_bigodista';

/**
 * Retorna apenas os personagens jogáveis cadastrados.
 */
export function getAvailableCharacters() {
  return CHARACTERS.filter((char) => char.available);
}

/**
 * Retorna a definição do personagem pelo id (com fallback para o personagem padrão).
 *
 * @param {string} characterId
 */
export function getCharacterById(characterId = DEFAULT_CHARACTER_ID) {
  return (
    CHARACTERS.find((char) => char.id === characterId && char.available) ||
    CHARACTERS.find((char) => char.id === DEFAULT_CHARACTER_ID) ||
    CHARACTERS[0]
  );
}

/**
 * Retorna o tipo de propulsão ('wheeled' | 'hover') e a configuração visual
 * mesclada com os padrões do tipo de veículo.
 *
 * @param {string} characterId
 */
export function getCharacterVisualProfile(characterId = DEFAULT_CHARACTER_ID) {
  const char = CHARACTERS.find((c) => c.id === characterId) || getCharacterById(characterId);
  const vehicleType = char?.vehicleType || VEHICLE_TYPES.WHEELED;
  const defaults = DEFAULT_VISUAL_CONFIG[vehicleType] || DEFAULT_VISUAL_CONFIG[VEHICLE_TYPES.WHEELED];
  return {
    vehicleType,
    visualConfig: { ...defaults, ...(char?.visualConfig || {}) },
  };
}

/**
 * Renderiza o frame SELECT ([0, 0]) da spritesheet de rostos em qualquer <canvas>
 * de card ou tela de seleção futura.
 *
 * Aceita tanto o `faceBundle` retornado pelo AssetLoader quanto um HTMLImageElement
 * ou HTMLCanvasElement carregado diretamente.
 *
 * @param {HTMLCanvasElement} targetCanvas
 * @param {object | HTMLImageElement | HTMLCanvasElement} faceSource
 * @param {object} [options]
 * @param {string} [options.background='#2B1B4E']
 * @param {number} [options.padding=0]
 * @returns {boolean} true se o frame foi desenhado com sucesso
 */
export function renderCharacterSelectFrame(
  targetCanvas,
  faceSource,
  { background = '#2B1B4E', padding = 0 } = {},
) {
  if (!targetCanvas || !faceSource) return false;
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return false;

  const w = targetCanvas.width;
  const h = targetCanvas.height;

  ctx.clearRect(0, 0, w, h);
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, w, h);
  }

  let frame = null;
  if (typeof faceSource.getFrameRect === 'function') {
    frame = faceSource.getFrameRect(FACE_STATES.SELECT);
  } else {
    const imgW = faceSource.width || faceSource.naturalWidth;
    const imgH = faceSource.height || faceSource.naturalHeight;
    if (!imgW || !imgH) return false;

    const cols = FACE_SPRITE_SHEET.COLS;
    const rows = imgW / imgH < 1.2 ? 3 : FACE_SPRITE_SHEET.ROWS;
    const frameW = imgW / cols;
    const frameH = imgH / rows;
    const [row, col] = getFaceSpriteCell(FACE_STATES.SELECT);

    frame = {
      image: faceSource,
      sx: col * frameW,
      sy: row * frameH,
      sw: frameW,
      sh: frameH,
    };
  }

  if (!frame || !frame.image) return false;

  const destW = Math.max(1, w - padding * 2);
  const destH = Math.max(1, h - padding * 2);
  ctx.drawImage(frame.image, frame.sx, frame.sy, frame.sw, frame.sh, padding, padding, destW, destH);
  return true;
}

/**
 * Extrai o frame SELECT ([0, 0]) como Data URL (PNG) pronto para uso em <img>
 * ou cards HTML na futura tela de seleção de personagens.
 *
 * @param {object | HTMLImageElement | HTMLCanvasElement} faceSource
 * @param {number} [size=160]
 * @param {object} [options]
 * @returns {string | null}
 */
export function extractCharacterSelectDataUrl(faceSource, size = 160, options = {}) {
  if (typeof document === 'undefined' || !faceSource) return null;
  const offscreen = document.createElement('canvas');
  offscreen.width = size;
  offscreen.height = size;

  const ok = renderCharacterSelectFrame(offscreen, faceSource, options);
  return ok ? offscreen.toDataURL('image/png') : null;
}
