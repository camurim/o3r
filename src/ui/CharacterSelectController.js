import {
  CHARACTERS,
  DEFAULT_CHARACTER_ID,
  getAvailableCharacters,
  renderCharacterSelectFrame,
} from '../config/characters.js';
import { DEFAULT_TRACK_ID } from '../config/tracks.js';
import { TrackStorage } from '../engine/TrackStorage.js';

/**
 * CharacterSelectController — Gerencia a Tela de Seleção ('SELECT'),
 * renderizando cards de pilotos (retrato [0, 0] + carro [0, 0]) e o seletor
 * de pistas, com navegação por mouse e teclado (Setas/WASD + Enter/Espaço).
 */
export class CharacterSelectController {
  constructor({ onSelectChange, onTrackChange, onConfirm, onOpenEditor } = {}) {
    this.cabinetFrame = document.getElementById('cabinet-frame');
    this.overlay = document.getElementById('character-select-screen');
    this.grid = document.getElementById('select-cards-grid');
    this.tracksGrid = document.getElementById('select-tracks-grid');
    this.startBtn = document.getElementById('select-start-btn');
    this.editorBtn = document.getElementById('select-editor-btn');

    this.onSelectChange = onSelectChange;
    this.onTrackChange = onTrackChange;
    this.onConfirm = onConfirm;
    this.onOpenEditor = onOpenEditor;

    this.availableCharacters = getAvailableCharacters();
    this.selectedId = DEFAULT_CHARACTER_ID;
    this.selectedTrackId = DEFAULT_TRACK_ID;
    this.isOpen = true;
    this._cards = new Map();
    this._trackButtons = new Map();
    this._onKeyDown = this._onKeyDown.bind(this);

    this._buildCards();
    this._buildTrackSelector();

    if (this.startBtn) {
      this.startBtn.addEventListener('click', () => {
        this.confirm();
      });
    }

    if (this.editorBtn && this.onOpenEditor) {
      this.editorBtn.addEventListener('click', () => {
        this.onOpenEditor();
      });
    }
  }

  attach() {
    window.addEventListener('keydown', this._onKeyDown, { passive: false });
  }

  detach() {
    window.removeEventListener('keydown', this._onKeyDown);
  }

  show(initialCharacterId = this.selectedId, initialTrackId = this.selectedTrackId) {
    this.isOpen = true;
    this.refreshTracks();
    if (initialCharacterId) {
      this.setSelected(initialCharacterId, { silent: true });
    }
    if (initialTrackId) {
      this.setSelectedTrack(initialTrackId, { silent: true });
    }
    if (this.overlay) this.overlay.hidden = false;
    if (this.cabinetFrame) this.cabinetFrame.classList.add('is-select-screen');
  }

  refreshTracks() {
    this._buildTrackSelector();
  }

  hide() {
    this.isOpen = false;
    if (this.overlay) this.overlay.hidden = true;
    if (this.cabinetFrame) this.cabinetFrame.classList.remove('is-select-screen');
  }

  setSelected(characterId, { silent = false } = {}) {
    const exists = this.availableCharacters.some((c) => c.id === characterId);
    if (!exists) return;

    const changed = this.selectedId !== characterId;
    this.selectedId = characterId;

    for (const [id, entry] of this._cards.entries()) {
      const isSelected = id === this.selectedId;
      entry.card.classList.toggle('is-selected', isSelected);
      entry.card.setAttribute('aria-selected', String(isSelected));
    }

    if (changed && !silent && this.onSelectChange) {
      this.onSelectChange(this.selectedId);
    }
  }

  setSelectedTrack(trackId, { silent = false } = {}) {
    const tracks = TrackStorage.listAll();
    const exists = tracks.some((t) => t.id === trackId);
    if (!exists) return;

    const changed = this.selectedTrackId !== trackId;
    this.selectedTrackId = trackId;

    for (const [id, btn] of this._trackButtons.entries()) {
      const isSelected = id === this.selectedTrackId;
      btn.classList.toggle('is-selected', isSelected);
      btn.setAttribute('aria-checked', String(isSelected));
    }

    if (changed && !silent && this.onTrackChange) {
      this.onTrackChange(this.selectedTrackId);
    }
  }

  /**
   * Atualiza as prévias de retrato ([0, 0]) e carro ([0, 0]) no card do personagem
   * assim que suas spritesheets terminam de carregar no AssetLoader.
   */
  setCharacterAssets(characterId, { vehicle, face }) {
    const entry = this._cards.get(characterId);
    if (!entry) return;

    if (entry.faceCanvas && face) {
      renderCharacterSelectFrame(entry.faceCanvas, face, {
        background: '#2B1B4E',
        padding: 4,
      });
    }

    if (entry.carCanvas && vehicle) {
      this._renderCarPreview(entry.carCanvas, vehicle);
    }
  }

  confirm() {
    if (!this.isOpen) return;
    if (this.onConfirm) {
      this.onConfirm(this.selectedId, this.selectedTrackId);
    }
  }

  _moveSelection(delta) {
    if (this.availableCharacters.length < 2) return;
    const idx = this.availableCharacters.findIndex((c) => c.id === this.selectedId);
    const nextIdx = (idx + delta + this.availableCharacters.length) % this.availableCharacters.length;
    this.setSelected(this.availableCharacters[nextIdx].id);
  }

  _moveTrackSelection(delta) {
    const tracks = TrackStorage.listAll();
    if (tracks.length < 2) return;
    const idx = tracks.findIndex((t) => t.id === this.selectedTrackId);
    const nextIdx = (idx + delta + tracks.length) % tracks.length;
    this.setSelectedTrack(tracks[nextIdx].id);
  }

  _onKeyDown(event) {
    if (!this.isOpen) return;

    if (event.code === 'ArrowLeft' || event.code === 'KeyA') {
      event.preventDefault();
      this._moveSelection(-1);
    } else if (event.code === 'ArrowRight' || event.code === 'KeyD') {
      event.preventDefault();
      this._moveSelection(1);
    } else if (event.code === 'ArrowUp' || event.code === 'KeyW') {
      event.preventDefault();
      this._moveTrackSelection(-1);
    } else if (event.code === 'ArrowDown' || event.code === 'KeyS') {
      event.preventDefault();
      this._moveTrackSelection(1);
    } else if (event.code === 'Enter' || event.code === 'Space') {
      event.preventDefault();
      this.confirm();
    }
  }

  _buildTrackSelector() {
    if (!this.tracksGrid) return;
    this.tracksGrid.innerHTML = '';
    this._trackButtons.clear();

    const tracks = TrackStorage.listAll();
    for (const track of tracks) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `track-option${track.id === this.selectedTrackId ? ' is-selected' : ''}`;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(track.id === this.selectedTrackId));

      const swatch = document.createElement('span');
      swatch.className = 'track-swatch';
      const [c1, c2, c3] = track.previewColors || ['#2B1B4E', '#FF2E88', '#FF9E2C'];
      swatch.style.background = `linear-gradient(180deg, ${c1} 0%, ${c2} 55%, ${c3} 100%)`;

      const info = document.createElement('div');
      info.className = 'track-info';

      const headerRow = document.createElement('div');
      headerRow.className = 'track-header-row';

      const nameEl = document.createElement('span');
      nameEl.className = 'track-name';
      nameEl.textContent = track.isCustom ? `★ ${track.name}` : track.name;

      const tagEl = document.createElement('span');
      tagEl.className = 'track-tag';
      tagEl.textContent = `${track.difficulty} • ${track.laps} VOLTAS`;

      headerRow.appendChild(nameEl);
      headerRow.appendChild(tagEl);

      const descEl = document.createElement('span');
      descEl.className = 'track-desc';
      descEl.textContent = track.description;

      info.appendChild(headerRow);
      info.appendChild(descEl);

      btn.appendChild(swatch);
      btn.appendChild(info);

      btn.addEventListener('click', () => {
        this.setSelectedTrack(track.id);
      });

      this.tracksGrid.appendChild(btn);
      this._trackButtons.set(track.id, btn);
    }
  }

  _buildCards() {
    if (!this.grid) return;
    this.grid.innerHTML = '';

    for (const char of CHARACTERS) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `char-card${char.available ? '' : ' is-locked'}`;
      card.setAttribute('role', 'option');
      card.setAttribute('aria-selected', String(char.id === this.selectedId));
      if (!char.available) {
        card.disabled = true;
      }

      const badge = document.createElement('span');
      badge.className = 'char-card-badge';
      badge.textContent = char.available ? 'SELECIONADO' : 'EM BREVE';
      card.appendChild(badge);

      let faceCanvas = null;
      let carCanvas = null;

      if (char.available) {
        const visuals = document.createElement('div');
        visuals.className = 'char-card-visuals';

        const portraitWrap = document.createElement('div');
        portraitWrap.className = 'char-portrait-wrap';
        faceCanvas = document.createElement('canvas');
        faceCanvas.className = 'char-portrait-canvas';
        faceCanvas.width = 160;
        faceCanvas.height = 160;
        portraitWrap.appendChild(faceCanvas);

        const carWrap = document.createElement('div');
        carWrap.className = 'char-car-wrap';
        carCanvas = document.createElement('canvas');
        carCanvas.className = 'char-car-canvas';
        carCanvas.width = 180;
        carCanvas.height = 135;
        carWrap.appendChild(carCanvas);

        visuals.appendChild(portraitWrap);
        visuals.appendChild(carWrap);
        card.appendChild(visuals);

        card.addEventListener('click', () => {
          if (this.selectedId === char.id) {
            this.confirm();
          } else {
            this.setSelected(char.id);
          }
        });
      } else {
        const locked = document.createElement('div');
        locked.className = 'char-locked-placeholder';
        locked.textContent = '?';
        card.appendChild(locked);
      }

      const nameEl = document.createElement('span');
      nameEl.className = 'char-card-name';
      nameEl.textContent = char.name;
      card.appendChild(nameEl);

      const carEl = document.createElement('span');
      carEl.className = 'char-card-car';
      carEl.textContent = char.carName || char.subtitle || '';
      card.appendChild(carEl);

      if (char.id === this.selectedId) {
        card.classList.add('is-selected');
      }

      this.grid.appendChild(card);
      this._cards.set(char.id, { card, faceCanvas, carCanvas });
    }
  }

  _renderCarPreview(canvas, vehicleBundle) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const frame = vehicleBundle.getFrameRect('straight', false);
    if (!frame || !frame.image) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Sombra suave sob a prévia do carro
    ctx.fillStyle = 'rgba(8, 3, 20, 0.55)';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.84, w * 0.34, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    const drawSize = Math.round(Math.min(w, h) * 0.96);
    const drawX = Math.round((w - drawSize) / 2);
    const bottomTrim = Math.round(drawSize * (frame.bottomPadRatio || 0));
    const drawY = Math.round(h * 0.86 - drawSize + bottomTrim);

    ctx.drawImage(
      frame.image,
      frame.sx,
      frame.sy,
      frame.sw,
      frame.sh,
      drawX,
      drawY,
      drawSize,
      drawSize,
    );
  }
}
