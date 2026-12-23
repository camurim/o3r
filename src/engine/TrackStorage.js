import {
  DEFAULT_PALETTE_ID,
  DEFAULT_TRACK_ID,
  OFFICIAL_TRACKS,
  TRACK_PALETTES,
} from '../config/tracks.js';

const STORAGE_KEY = 'o3r_custom_tracks_v1';
const CUSTOM_ID_PREFIX = 'custom_';

const VALID_SEGMENT_TYPES = new Set([
  'straight',
  'curve',
  'hill',
  'rollingHills',
  'downhillToEnd',
]);

function slugify(text) {
  return String(text || 'pista')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32) || 'pista';
}

function normalizeSegment(raw) {
  if (!raw || typeof raw !== 'object' || !VALID_SEGMENT_TYPES.has(raw.type)) {
    return null;
  }

  const seg = { type: raw.type };

  if (raw.length !== undefined) seg.length = raw.length;
  if (raw.curve !== undefined) seg.curve = raw.curve;
  if (raw.hill !== undefined) seg.hill = raw.hill;
  if (raw.direction !== undefined) seg.direction = raw.direction < 0 ? -1 : 1;
  if (raw.hillDirection !== undefined) seg.hillDirection = raw.hillDirection < 0 ? -1 : 1;

  return seg;
}

function normalizeCustomTrack(input, { fallbackId = null } = {}) {
  if (!input || typeof input !== 'object') {
    throw new Error('[TrackStorage] Definição de pista inválida.');
  }

  const name = String(input.name || 'Pista Customizada').trim() || 'Pista Customizada';
  const paletteId = TRACK_PALETTES[input.paletteId] ? input.paletteId : DEFAULT_PALETTE_ID;
  const segments = Array.isArray(input.segments)
    ? input.segments.map(normalizeSegment).filter(Boolean)
    : [];

  if (segments.length === 0) {
    throw new Error('[TrackStorage] A pista precisa ter ao menos um segmento válido.');
  }

  const rawId = fallbackId || input.id;
  let id = rawId ? String(rawId).trim() : `${CUSTOM_ID_PREFIX}${slugify(name)}_${Date.now().toString(36)}`;
  if (!id.startsWith(CUSTOM_ID_PREFIX)) {
    id = `${CUSTOM_ID_PREFIX}${slugify(id)}`;
  }

  const palette = TRACK_PALETTES[paletteId];
  const defaultPreview = [palette.sky.upper, palette.sky.lower, palette.sky.horizon];

  return {
    id,
    name,
    difficulty: String(input.difficulty || 'CUSTOM').toUpperCase(),
    description: String(input.description || 'Pista criada pelo usuário.').trim(),
    laps: Math.max(1, Math.min(10, Number(input.laps) || 2)),
    initialTime: Math.max(15, Math.min(180, Number(input.initialTime) || 45)),
    rivalCount: Math.max(9, Math.min(40, Number(input.rivalCount) || 28)),
    paletteId,
    previewColors:
      Array.isArray(input.previewColors) && input.previewColors.length >= 3
        ? input.previewColors.slice(0, 3)
        : defaultPreview,
    isCustom: true,
    updatedAt: new Date().toISOString(),
    segments,
  };
}

/**
 * TrackStorage — Helper de persistência local em localStorage para salvar,
 * listar, editar e deletar pistas customizadas em JSON (`isCustom: true`),
 * protegendo as pistas oficiais contra alteração ou exclusão.
 */
export const TrackStorage = {
  isOfficial(trackId) {
    return OFFICIAL_TRACKS.some((t) => t.id === trackId);
  },

  listCustom() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((item) => {
          try {
            return normalizeCustomTrack(item, { fallbackId: item?.id });
          } catch {
            return null;
          }
        })
        .filter(Boolean);
    } catch {
      return [];
    }
  },

  listAll() {
    return [...OFFICIAL_TRACKS, ...this.listCustom()];
  },

  getById(trackId = DEFAULT_TRACK_ID) {
    const normalizedId = trackId === 'serra_cafe' ? 'serra_do_cafe' : trackId;
    const all = this.listAll();
    return all.find((t) => t.id === normalizedId) || OFFICIAL_TRACKS[0];
  },

  /**
   * Salva uma nova pista customizada ou sobrescreve uma pista customizada existente.
   * Pistas oficiais nunca podem ser sobrescritas diretamente.
   */
  save(trackJson) {
    if (trackJson?.id && this.isOfficial(trackJson.id)) {
      throw new Error(
        `[TrackStorage] A pista oficial "${trackJson.id}" é protegida. Remova ou altere o id para salvar uma cópia customizada.`,
      );
    }

    const normalized = normalizeCustomTrack(trackJson);
    const customList = this.listCustom();
    const existingIdx = customList.findIndex((t) => t.id === normalized.id);

    if (existingIdx >= 0) {
      customList[existingIdx] = normalized;
    } else {
      customList.push(normalized);
    }

    this._persist(customList);
    return normalized;
  },

  /**
   * Edita uma pista customizada existente preservando seu id.
   */
  update(trackId, patch) {
    if (this.isOfficial(trackId)) {
      throw new Error(`[TrackStorage] Não é permitido editar a pista oficial "${trackId}".`);
    }

    const customList = this.listCustom();
    const idx = customList.findIndex((t) => t.id === trackId);
    if (idx < 0) {
      throw new Error(`[TrackStorage] Pista customizada "${trackId}" não encontrada.`);
    }

    const merged = { ...customList[idx], ...patch, id: trackId, isCustom: true };
    const normalized = normalizeCustomTrack(merged, { fallbackId: trackId });
    customList[idx] = normalized;
    this._persist(customList);
    return normalized;
  },

  /**
   * Remove uma pista customizada. Pistas oficiais são protegidas contra exclusão.
   *
   * @returns {boolean} true se removida, false se não encontrada ou oficial
   */
  delete(trackId) {
    if (this.isOfficial(trackId)) {
      console.warn(`[TrackStorage] Exclusão bloqueada: "${trackId}" é uma pista oficial.`);
      return false;
    }

    const customList = this.listCustom();
    const nextList = customList.filter((t) => t.id !== trackId);
    if (nextList.length === customList.length) {
      return false;
    }

    this._persist(nextList);
    return true;
  },

  /**
   * Exporta uma pista (oficial ou customizada) como string JSON formatada.
   */
  exportJSON(trackId) {
    const track = this.getById(trackId);
    return JSON.stringify(track, null, 2);
  },

  /**
   * Importa uma pista a partir de string JSON (ou objeto) como pista customizada.
   */
  importJSON(jsonStringOrObject) {
    const data =
      typeof jsonStringOrObject === 'string'
        ? JSON.parse(jsonStringOrObject)
        : { ...jsonStringOrObject };

    if (data.id && this.isOfficial(data.id)) {
      data.id = `${CUSTOM_ID_PREFIX}${data.id}_${Date.now().toString(36)}`;
    }
    return this.save(data);
  },

  _persist(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch (err) {
      console.error('[TrackStorage] Falha ao salvar pistas customizadas no localStorage:', err);
      throw err;
    }
  },
};
