import { PALETTE } from '../config/theme.js';
import { DEFAULT_PALETTE_ID, TRACK_PALETTES } from '../config/tracks.js';
import { TrackStorage } from '../engine/TrackStorage.js';
import { TrackBuilder } from '../world/TrackBuilder.js';

const CURVE_ANGLE_SCALE = 0.0036;

const PIECE_LABELS = Object.freeze({
  straight: 'RETA',
  curve: 'CURVA',
  hill: 'COLINA',
  rollingHills: 'ONDULAÇÕES',
  downhillToEnd: 'DESCIDA FINAL',
});

const VALID_TYPES = new Set(Object.keys(PIECE_LABELS));

function createBlankTrack() {
  return {
    id: null,
    name: 'Nova Pista',
    difficulty: 'CUSTOM',
    description: 'Pista criada no Editor Visual O3R.',
    laps: 2,
    initialTime: 45,
    rivalCount: 28,
    paletteId: DEFAULT_PALETTE_ID,
    isCustom: true,
    segments: [{ type: 'straight', length: 'MEDIUM' }],
  };
}

function makePieceTemplate(kind) {
  switch (kind) {
    case 'straight':
      return { type: 'straight', length: 'MEDIUM' };
    case 'curveLeft':
      return { type: 'curve', length: 'MEDIUM', curve: 'MEDIUM', hill: 'NONE', direction: -1 };
    case 'curveRight':
      return { type: 'curve', length: 'MEDIUM', curve: 'MEDIUM', hill: 'NONE', direction: 1 };
    case 'hill':
      return { type: 'hill', length: 'MEDIUM', hill: 'MEDIUM', direction: 1 };
    case 'rollingHills':
      return { type: 'rollingHills', length: 'SHORT', hill: 'LOW' };
    case 'downhillToEnd':
      return { type: 'downhillToEnd', length: 140 };
    default:
      return { type: 'straight', length: 'MEDIUM' };
  }
}

/**
 * TrackEditorController — Editor Visual de Pistas do O3R.
 * Suporta criação/edição de segmentos, preview 2D ao vivo, persistência em
 * localStorage via TrackStorage, exportar/importar JSON e teste imediato.
 */
export class TrackEditorController {
  constructor({ onTestTrack, onClose, onTracksChanged } = {}) {
    this.overlay = document.getElementById('track-editor-screen');
    this.toastEl = document.getElementById('ed-toast');

    this.newBtn = document.getElementById('ed-new-btn');
    this.loadSelect = document.getElementById('ed-load-select');
    this.loadBtn = document.getElementById('ed-load-btn');
    this.deleteBtn = document.getElementById('ed-delete-btn');
    this.saveBtn = document.getElementById('ed-save-btn');
    this.exportBtn = document.getElementById('ed-export-btn');
    this.importBtn = document.getElementById('ed-import-btn');
    this.importInput = document.getElementById('ed-import-input');
    this.testBtn = document.getElementById('ed-test-btn');
    this.closeBtn = document.getElementById('ed-close-btn');

    this.nameInput = document.getElementById('ed-track-name');
    this.paletteSelect = document.getElementById('ed-track-palette');
    this.difficultySelect = document.getElementById('ed-track-difficulty');
    this.lapsInput = document.getElementById('ed-track-laps');
    this.timeInput = document.getElementById('ed-track-time');

    this.previewCanvas = document.getElementById('ed-preview-canvas');
    this.previewCtx = this.previewCanvas ? this.previewCanvas.getContext('2d') : null;
    this.previewStats = document.getElementById('ed-preview-stats');
    this.timelineEl = document.getElementById('ed-timeline');

    this.onTestTrack = onTestTrack;
    this.onClose = onClose;
    this.onTracksChanged = onTracksChanged;

    this.isOpen = false;
    this.draft = createBlankTrack();
    this._previewBuilder = new TrackBuilder();
    this._toastTimer = null;

    this._bindEvents();
    this._populateLoadSelect();
    this._syncFormFromDraft();
    this._renderTimeline();
    this._renderPreview();
  }

  show() {
    this.isOpen = true;
    this._populateLoadSelect();
    if (this.overlay) this.overlay.hidden = false;
    this._renderPreview();
  }

  hide() {
    this.isOpen = false;
    if (this.overlay) this.overlay.hidden = true;
  }

  getDraftTrackJSON() {
    this._readFormIntoDraft();
    const palette = TRACK_PALETTES[this.draft.paletteId] || TRACK_PALETTES[DEFAULT_PALETTE_ID];
    const safeId =
      this.draft.id ||
      `custom_${String(this.draft.name || 'pista')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'pista'}`;

    return {
      id: safeId,
      name: this.draft.name,
      difficulty: this.draft.difficulty,
      description: this.draft.description,
      laps: this.draft.laps,
      initialTime: this.draft.initialTime,
      rivalCount: this.draft.rivalCount || 28,
      paletteId: this.draft.paletteId,
      previewColors: [palette.sky.upper, palette.sky.lower, palette.sky.horizon],
      isCustom: true,
      segments: this.draft.segments.map((s) => ({ ...s })),
    };
  }

  _bindEvents() {
    if (this.newBtn) {
      this.newBtn.addEventListener('click', () => {
        this.draft = createBlankTrack();
        this._syncFormFromDraft();
        this._renderTimeline();
        this._renderPreview();
        this._showToast('Nova pista iniciada com reta de largada.');
      });
    }

    if (this.loadSelect) {
      this.loadSelect.addEventListener('change', () => this._syncDeleteButton());
    }

    if (this.loadBtn) {
      this.loadBtn.addEventListener('click', () => this._handleLoadSelected());
    }

    if (this.deleteBtn) {
      this.deleteBtn.addEventListener('click', () => this._handleDeleteSelected());
    }

    if (this.saveBtn) {
      this.saveBtn.addEventListener('click', () => this._handleSave());
    }

    if (this.exportBtn) {
      this.exportBtn.addEventListener('click', () => this._handleExportJSON());
    }

    if (this.importBtn && this.importInput) {
      this.importBtn.addEventListener('click', () => {
        this.importInput.value = '';
        this.importInput.click();
      });
      this.importInput.addEventListener('change', (e) => this._handleImportFile(e));
    }

    if (this.testBtn) {
      this.testBtn.addEventListener('click', () => {
        if (this.draft.segments.length === 0) {
          this._showToast('Adicione pelo menos uma peça antes de testar.', true);
          return;
        }
        const json = this.getDraftTrackJSON();
        if (this.onTestTrack) this.onTestTrack(json);
      });
    }

    if (this.closeBtn) {
      this.closeBtn.addEventListener('click', () => {
        if (this.onClose) this.onClose();
      });
    }

    const onMetaChange = () => {
      this._readFormIntoDraft();
      this._renderPreview();
    };
    [this.nameInput, this.paletteSelect, this.difficultySelect, this.lapsInput, this.timeInput].forEach((el) => {
      if (el) el.addEventListener('change', onMetaChange);
    });

    if (this.overlay) {
      this.overlay.querySelectorAll('[data-add-piece]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const piece = makePieceTemplate(btn.dataset.addPiece);
          this.draft.segments.push(piece);
          this._renderTimeline();
          this._renderPreview();
          if (this.timelineEl) {
            this.timelineEl.scrollTop = this.timelineEl.scrollHeight;
          }
        });
      });
    }
  }

  _populateLoadSelect() {
    if (!this.loadSelect) return;
    const prevValue = this.loadSelect.value;
    this.loadSelect.innerHTML = '';

    const allTracks = TrackStorage.listAll();
    const officialGroup = document.createElement('optgroup');
    officialGroup.label = 'Pistas Oficiais (duplicar)';

    const customGroup = document.createElement('optgroup');
    customGroup.label = 'Pistas Customizadas';

    let hasCustom = false;
    for (const track of allTracks) {
      const opt = document.createElement('option');
      opt.value = track.id;
      opt.textContent = track.isCustom ? `★ ${track.name}` : track.name;
      if (track.isCustom) {
        customGroup.appendChild(opt);
        hasCustom = true;
      } else {
        officialGroup.appendChild(opt);
      }
    }

    this.loadSelect.appendChild(officialGroup);
    if (hasCustom) {
      this.loadSelect.appendChild(customGroup);
    }

    if (prevValue && allTracks.some((t) => t.id === prevValue)) {
      this.loadSelect.value = prevValue;
    }
    this._syncDeleteButton();
  }

  _syncDeleteButton() {
    if (!this.deleteBtn || !this.loadSelect) return;
    const selectedId = this.loadSelect.value;
    const canDelete = Boolean(selectedId) && !TrackStorage.isOfficial(selectedId);
    this.deleteBtn.hidden = !canDelete;
  }

  _handleLoadSelected() {
    if (!this.loadSelect || !this.loadSelect.value) return;
    const source = TrackStorage.getById(this.loadSelect.value);
    if (!source) return;

    const isOfficial = TrackStorage.isOfficial(source.id);
    this.draft = {
      id: isOfficial ? null : source.id,
      name: isOfficial ? `${source.name} (Cópia)` : source.name,
      difficulty: source.difficulty || 'CUSTOM',
      description: source.description || 'Pista editada no Editor Visual.',
      laps: source.laps || 2,
      initialTime: source.initialTime || 45,
      rivalCount: source.rivalCount || 28,
      paletteId: source.paletteId || DEFAULT_PALETTE_ID,
      isCustom: true,
      segments: (source.segments || []).map((s) => ({ ...s })),
    };

    this._syncFormFromDraft();
    this._renderTimeline();
    this._renderPreview();
    this._showToast(
      isOfficial
        ? `Cópia editável de "${source.name}" carregada.`
        : `Pista "${source.name}" carregada.`,
    );
  }

  _handleDeleteSelected() {
    if (!this.loadSelect || !this.loadSelect.value) return;
    const id = this.loadSelect.value;
    if (TrackStorage.isOfficial(id)) {
      this._showToast('Pistas oficiais não podem ser excluídas.', true);
      return;
    }

    const removed = TrackStorage.delete(id);
    if (removed) {
      if (this.draft.id === id) {
        this.draft.id = null;
      }
      this._populateLoadSelect();
      if (this.onTracksChanged) this.onTracksChanged();
      this._showToast('Pista customizada excluída.');
    }
  }

  _handleSave() {
    this._readFormIntoDraft();
    if (this.draft.segments.length === 0) {
      this._showToast('Adicione pelo menos uma peça para salvar.', true);
      return;
    }

    try {
      const saved = TrackStorage.save({
        ...this.draft,
        id: this.draft.id || undefined,
      });
      this.draft.id = saved.id;
      this._populateLoadSelect();
      if (this.loadSelect) {
        this.loadSelect.value = saved.id;
        this._syncDeleteButton();
      }
      if (this.onTracksChanged) this.onTracksChanged(saved.id);
      this._showToast(`Pista "${saved.name}" salva no navegador!`);
    } catch (err) {
      this._showToast(err.message || 'Erro ao salvar pista.', true);
    }
  }

  _handleExportJSON() {
    if (this.draft.segments.length === 0) {
      this._showToast('Adicione peças antes de exportar o JSON.', true);
      return;
    }

    const json = this.getDraftTrackJSON();
    const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${json.id}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    this._showToast(`Exportado: ${json.id}.json`);
  }

  async _handleImportFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const validated = this._validateImportedTrack(parsed);

      this.draft = validated;
      this._syncFormFromDraft();
      this._renderTimeline();
      this._renderPreview();
      this._showToast(`Pista "${validated.name}" importada! Clique em SALVAR para persistir.`);
    } catch (err) {
      this._showToast(err.message || 'Arquivo JSON inválido.', true);
    }
  }

  _validateImportedTrack(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('JSON inválido: esperado um objeto de pista.');
    }
    if (!Array.isArray(data.segments) || data.segments.length === 0) {
      throw new Error('JSON inválido: o campo "segments" deve ser um array não vazio.');
    }

    const segments = data.segments
      .filter((s) => s && typeof s === 'object' && VALID_TYPES.has(s.type))
      .map((s) => ({ ...s }));

    if (segments.length === 0) {
      throw new Error('JSON inválido: nenhum segmento com "type" válido encontrado.');
    }

    const isOfficialId = data.id && TrackStorage.isOfficial(data.id);
    return {
      id: isOfficialId ? null : data.id || null,
      name: String(data.name || 'Pista Importada').trim() || 'Pista Importada',
      difficulty: String(data.difficulty || 'CUSTOM').toUpperCase(),
      description: String(data.description || 'Pista importada via JSON.').trim(),
      laps: Math.max(1, Math.min(5, Number(data.laps) || 2)),
      initialTime: Math.max(15, Math.min(180, Number(data.initialTime) || 45)),
      rivalCount: Math.max(9, Math.min(40, Number(data.rivalCount) || 28)),
      paletteId: TRACK_PALETTES[data.paletteId] ? data.paletteId : DEFAULT_PALETTE_ID,
      isCustom: true,
      segments,
    };
  }

  _syncFormFromDraft() {
    if (this.nameInput) this.nameInput.value = this.draft.name;
    if (this.paletteSelect) this.paletteSelect.value = this.draft.paletteId;
    if (this.difficultySelect) this.difficultySelect.value = this.draft.difficulty;
    if (this.lapsInput) this.lapsInput.value = String(this.draft.laps);
    if (this.timeInput) this.timeInput.value = String(this.draft.initialTime);
  }

  _readFormIntoDraft() {
    if (this.nameInput) this.draft.name = this.nameInput.value.trim() || 'Minha Pista';
    if (this.paletteSelect) this.draft.paletteId = this.paletteSelect.value || DEFAULT_PALETTE_ID;
    if (this.difficultySelect) this.draft.difficulty = this.difficultySelect.value || 'CUSTOM';
    if (this.lapsInput) this.draft.laps = Math.max(1, Math.min(5, Number(this.lapsInput.value) || 2));
    if (this.timeInput) this.draft.initialTime = Math.max(15, Math.min(180, Number(this.timeInput.value) || 45));
  }

  _renderTimeline() {
    if (!this.timelineEl) return;
    this.timelineEl.innerHTML = '';

    this.draft.segments.forEach((seg, index) => {
      const row = document.createElement('div');
      row.className = 'ed-seg-row';

      const idxEl = document.createElement('span');
      idxEl.className = 'ed-seg-index';
      idxEl.textContent = `${index + 1}.`;

      const typeEl = document.createElement('span');
      typeEl.className = 'ed-seg-type';
      typeEl.textContent = PIECE_LABELS[seg.type] || seg.type;

      const controls = document.createElement('div');
      controls.className = 'ed-seg-controls';

      if (seg.type === 'downhillToEnd') {
        controls.appendChild(
          this._makeNumberControl('COMP', Number(seg.length) || 140, 40, 260, (val) => {
            seg.length = val;
            this._renderPreview();
          }),
        );
      } else {
        controls.appendChild(
          this._makeSelectControl('COMP', seg.length || 'MEDIUM', ['SHORT', 'MEDIUM', 'LONG'], (val) => {
            seg.length = val;
            this._renderPreview();
          }),
        );
      }

      if (seg.type === 'curve') {
        controls.appendChild(
          this._makeSelectControl('DIR', String(seg.direction === -1 ? -1 : 1), [
            { value: '-1', label: 'ESQ' },
            { value: '1', label: 'DIR' },
          ], (val) => {
            seg.direction = Number(val);
            this._renderPreview();
          }),
        );
        controls.appendChild(
          this._makeSelectControl('CURVA', seg.curve || 'MEDIUM', ['EASY', 'MEDIUM', 'HARD'], (val) => {
            seg.curve = val;
            this._renderPreview();
          }),
        );
        controls.appendChild(
          this._makeSelectControl('RELEVO', seg.hill || 'NONE', ['NONE', 'LOW', 'MEDIUM', 'HIGH'], (val) => {
            seg.hill = val;
            this._renderPreview();
          }),
        );
      } else if (seg.type === 'hill') {
        controls.appendChild(
          this._makeSelectControl('DIR', String(seg.direction === -1 ? -1 : 1), [
            { value: '1', label: 'SUBIDA' },
            { value: '-1', label: 'DESCIDA' },
          ], (val) => {
            seg.direction = Number(val);
            this._renderPreview();
          }),
        );
        controls.appendChild(
          this._makeSelectControl('ALT', seg.hill || 'MEDIUM', ['LOW', 'MEDIUM', 'HIGH'], (val) => {
            seg.hill = val;
            this._renderPreview();
          }),
        );
      } else if (seg.type === 'rollingHills') {
        controls.appendChild(
          this._makeSelectControl('ALT', seg.hill || 'LOW', ['LOW', 'MEDIUM', 'HIGH'], (val) => {
            seg.hill = val;
            this._renderPreview();
          }),
        );
      }

      const actions = document.createElement('div');
      actions.className = 'ed-seg-actions';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'ed-icon-btn';
      upBtn.textContent = '↑';
      upBtn.title = 'Mover para cima';
      upBtn.disabled = index === 0;
      upBtn.addEventListener('click', () => {
        if (index === 0) return;
        const tmp = this.draft.segments[index - 1];
        this.draft.segments[index - 1] = this.draft.segments[index];
        this.draft.segments[index] = tmp;
        this._renderTimeline();
        this._renderPreview();
      });

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'ed-icon-btn';
      downBtn.textContent = '↓';
      downBtn.title = 'Mover para baixo';
      downBtn.disabled = index === this.draft.segments.length - 1;
      downBtn.addEventListener('click', () => {
        if (index >= this.draft.segments.length - 1) return;
        const tmp = this.draft.segments[index + 1];
        this.draft.segments[index + 1] = this.draft.segments[index];
        this.draft.segments[index] = tmp;
        this._renderTimeline();
        this._renderPreview();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'ed-icon-btn ed-icon-btn--del';
      delBtn.textContent = '✕';
      delBtn.title = 'Remover peça';
      delBtn.addEventListener('click', () => {
        this.draft.segments.splice(index, 1);
        this._renderTimeline();
        this._renderPreview();
      });

      actions.append(upBtn, downBtn, delBtn);
      row.append(idxEl, typeEl, controls, actions);
      this.timelineEl.appendChild(row);
    });
  }

  _makeSelectControl(labelText, currentValue, options, onChange) {
    const label = document.createElement('label');
    label.textContent = labelText;

    const select = document.createElement('select');
    select.className = 'ed-select';
    options.forEach((opt) => {
      const optionEl = document.createElement('option');
      if (typeof opt === 'string') {
        optionEl.value = opt;
        optionEl.textContent = opt;
      } else {
        optionEl.value = opt.value;
        optionEl.textContent = opt.label;
      }
      select.appendChild(optionEl);
    });
    select.value = String(currentValue);
    select.addEventListener('change', () => onChange(select.value));

    label.appendChild(select);
    return label;
  }

  _makeNumberControl(labelText, currentValue, min, max, onChange) {
    const label = document.createElement('label');
    label.textContent = labelText;

    const input = document.createElement('input');
    input.className = 'ed-input';
    input.type = 'number';
    input.min = String(min);
    input.max = String(max);
    input.step = '10';
    input.value = String(currentValue);
    input.addEventListener('change', () => {
      const num = Math.max(min, Math.min(max, Number(input.value) || min));
      input.value = String(num);
      onChange(num);
    });

    label.appendChild(input);
    return label;
  }

  _renderPreview() {
    const ctx = this.previewCtx;
    const canvas = this.previewCanvas;
    if (!ctx || !canvas) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (this.draft.segments.length === 0) {
      if (this.previewStats) this.previewStats.textContent = '0 segs';
      return;
    }

    const built = this._previewBuilder.buildTrack(this.getDraftTrackJSON());
    const segs = built.segments;
    if (this.previewStats) {
      this.previewStats.textContent = `${segs.length} segs • ${this.draft.segments.length} peças`;
    }
    if (segs.length < 2) return;

    const rawPoints = [];
    let x = 0;
    let y = 0;
    let angle = -Math.PI / 2;
    for (let i = 0; i < segs.length; i++) {
      angle += (segs[i].curve || 0) * CURVE_ANGLE_SCALE;
      x += Math.cos(angle);
      y += Math.sin(angle);
      rawPoints.push({ x, y });
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of rawPoints) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }

    const pad = 16;
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanY);
    const offX = (w - spanX * scale) / 2 - minX * scale;
    const offY = (h - spanY * scale) / 2 - minY * scale;

    const paletteObj = TRACK_PALETTES[this.draft.paletteId] || TRACK_PALETTES[DEFAULT_PALETTE_ID];
    const accent = paletteObj?.road?.LIGHT?.rumble || PALETTE.RETRO_MAGENTA;

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const drawPath = () => {
      ctx.beginPath();
      ctx.moveTo(rawPoints[0].x * scale + offX, rawPoints[0].y * scale + offY);
      const step = Math.max(1, Math.floor(rawPoints.length / 260));
      for (let i = step; i < rawPoints.length; i += step) {
        ctx.lineTo(rawPoints[i].x * scale + offX, rawPoints[i].y * scale + offY);
      }
      const last = rawPoints[rawPoints.length - 1];
      ctx.lineTo(last.x * scale + offX, last.y * scale + offY);
    };

    drawPath();
    ctx.strokeStyle = accent;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 10;
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.shadowBlur = 0;
    drawPath();
    ctx.strokeStyle = '#140B29';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Marcador de largada
    ctx.fillStyle = PALETTE.SUNSET_GOLD;
    ctx.beginPath();
    ctx.arc(rawPoints[0].x * scale + offX, rawPoints[0].y * scale + offY, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _showToast(message, isError = false) {
    if (!this.toastEl) return;
    this.toastEl.textContent = message;
    this.toastEl.classList.toggle('is-error', isError);
    this.toastEl.classList.add('is-visible');

    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.toastEl.classList.remove('is-visible');
    }, 2600);
  }
}
