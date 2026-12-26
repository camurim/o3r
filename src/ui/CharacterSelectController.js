import {
  CHARACTERS,
  DEFAULT_CHARACTER_ID,
  getAvailableCharacters,
  renderCharacterSelectFrame,
} from '../config/characters.js';
import { DEFAULT_TRACK_ID, getTrackById } from '../config/tracks.js';
import { TrackStorage } from '../engine/TrackStorage.js';
import { CHAMPIONSHIP_TRACK_ORDER, GAME_MODES } from '../world/ChampionshipManager.js';

/**
 * CharacterSelectController — Gerencia a Tela de Seleção ('SELECT'),
 * incluindo seletor de modo ('SINGLE_RACE' vs 'CHAMPIONSHIP'), cards de pilotos,
 * seletor de pistas (em Corrida Única) e roteiro das 5 etapas (em Campeonato).
 */
export class CharacterSelectController {
  constructor({ onModeChange, onSelectChange, onTrackChange, onConfirm, onOpenEditor, onOpenLan } = {}) {
    this.cabinetFrame = document.getElementById('cabinet-frame');
    this.overlay = document.getElementById('character-select-screen');
    this.grid = document.getElementById('select-cards-grid');
    this.pilotCounter = document.getElementById('select-pilot-counter');
    this.pilotPrevBtn = document.getElementById('pilot-prev-btn');
    this.pilotNextBtn = document.getElementById('pilot-next-btn');
    this.trackSection = document.getElementById('select-track-section');
    this.tracksGrid = document.getElementById('select-tracks-grid');
    this.trackCounter = document.getElementById('select-track-counter');
    this.trackPrevBtn = document.getElementById('track-prev-btn');
    this.trackNextBtn = document.getElementById('track-next-btn');
    this.roadmapSection = document.getElementById('select-championship-roadmap');
    this.roadmapSteps = document.getElementById('roadmap-steps');
    this.modeButtons = Array.from(document.querySelectorAll('.mode-btn'));
    this.playerCountButtons = Array.from(document.querySelectorAll('.player-count-btn'));
    this.modeSelectorEl = document.querySelector('.mode-selector');
    this.selectHintEl = document.getElementById('select-hint');
    this.startBtn = document.getElementById('select-start-btn');
    this.lanBtn = document.getElementById('select-lan-btn');
    this.editorBtn = document.getElementById('select-editor-btn');

    this.onModeChange = onModeChange;
    this.onSelectChange = onSelectChange;
    this.onTrackChange = onTrackChange;
    this.onConfirm = onConfirm;
    this.onOpenEditor = onOpenEditor;
    this.onOpenLan = onOpenLan;

    this.availableCharacters = getAvailableCharacters();
    this.playerCount = 1;
    this.selectedMode = GAME_MODES.SINGLE_RACE;
    this.selectedId = DEFAULT_CHARACTER_ID;
    const secondDefault =
      this.availableCharacters.find((c) => c.id !== DEFAULT_CHARACTER_ID)?.id || DEFAULT_CHARACTER_ID;
    this.selectedIds = [DEFAULT_CHARACTER_ID, secondDefault];
    this.readyStates = [false, false];
    this._activeMouseSlot = 0;
    this.selectedTrackId = DEFAULT_TRACK_ID;
    this.isOpen = true;
    this._cards = new Map();
    this._trackButtons = new Map();
    this._interactLockedUntil = 0;
    this._carouselDragState = new WeakMap();
    this._onKeyDown = this._onKeyDown.bind(this);

    this._buildCards();
    this._buildTrackSelector();
    this._buildChampionshipRoadmap();
    this._bindModeButtons();
    this._bindPlayerCountButtons();
    this._bindCarouselTouchGuard(this.grid);
    this._bindCarouselTouchGuard(this.tracksGrid);
    this._syncModeUI();

    if (this.startBtn) {
      this.startBtn.addEventListener('click', () => {
        if (this._isInteractionLocked()) return;
        this.confirm();
      });
    }

    if (this.editorBtn && this.onOpenEditor) {
      this.editorBtn.addEventListener('click', () => {
        if (this._isInteractionLocked()) return;
        this.onOpenEditor();
      });
    }

    if (this.lanBtn && this.onOpenLan) {
      this.lanBtn.addEventListener('click', () => {
        if (this._isInteractionLocked()) return;
        this.onOpenLan();
      });
    }

    if (this.pilotPrevBtn) {
      this.pilotPrevBtn.addEventListener('click', () => {
        this._moveSelection(-1);
        this.pilotPrevBtn.blur();
      });
    }

    if (this.pilotNextBtn) {
      this.pilotNextBtn.addEventListener('click', () => {
        this._moveSelection(1);
        this.pilotNextBtn.blur();
      });
    }

    if (this.grid) {
      this.grid.addEventListener(
        'wheel',
        (event) => {
          if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
            event.preventDefault();
            this.grid.scrollBy({ left: event.deltaY * 1.4, behavior: 'smooth' });
          }
        },
        { passive: false },
      );
    }

    if (this.trackPrevBtn) {
      this.trackPrevBtn.addEventListener('click', () => {
        this._moveTrackSelection(-1);
        this.trackPrevBtn.blur();
      });
    }

    if (this.trackNextBtn) {
      this.trackNextBtn.addEventListener('click', () => {
        this._moveTrackSelection(1);
        this.trackNextBtn.blur();
      });
    }

    if (this.tracksGrid) {
      this.tracksGrid.addEventListener(
        'wheel',
        (event) => {
          if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
            event.preventDefault();
            this.tracksGrid.scrollBy({ left: event.deltaY * 1.4, behavior: 'smooth' });
          }
        },
        { passive: false },
      );
    }
  }

  attach() {
    window.addEventListener('keydown', this._onKeyDown, { passive: false });
  }

  detach() {
    window.removeEventListener('keydown', this._onKeyDown);
  }

  /**
   * Navegação da tela de seleção via Gamepad (1P ou 2P).
   */
  handleGamepadInput(pad0, pad1) {
    if (!this.isOpen) return;

    if (this.playerCount === 2) {
      if (pad0?.navLeft) this._moveSelection(-1, 0);
      if (pad0?.navRight) this._moveSelection(1, 0);
      if (pad0?.navConfirm) this._togglePlayerReady(0);
      if (pad0?.navUp) this._moveTrackSelection(-1);
      if (pad0?.navDown) this._moveTrackSelection(1);

      if (pad1?.navLeft) this._moveSelection(-1, 1);
      if (pad1?.navRight) this._moveSelection(1, 1);
      if (pad1?.navConfirm) this._togglePlayerReady(1);
      return;
    }

    if (pad0?.navLeft) this._moveSelection(-1, 0);
    if (pad0?.navRight) this._moveSelection(1, 0);
    if (this.selectedMode === GAME_MODES.SINGLE_RACE) {
      if (pad0?.navUp) this._moveTrackSelection(-1);
      if (pad0?.navDown) this._moveTrackSelection(1);
    }
    if (pad0?.navConfirm) this.confirm();
  }

  show(
    initialCharacterId = this.selectedId,
    initialTrackId = this.selectedTrackId,
    initialMode = this.selectedMode,
    initialPlayerCount = this.playerCount,
    initialSelectedIds = this.selectedIds,
  ) {
    this.isOpen = true;
    // Evita ghost-click/toque residual de menus anteriores acionando controles errados no Android
    this._interactLockedUntil = performance.now() + 240;
    this.readyStates = [false, false];
    this._activeMouseSlot = 0;
    this.refreshTracks();
    if (Array.isArray(initialSelectedIds) && initialSelectedIds.length >= 2) {
      this.selectedIds = [initialSelectedIds[0], initialSelectedIds[1]];
    }
    this.setPlayerCount(initialPlayerCount || 1, { silent: true });
    if (initialMode && this.playerCount === 1) {
      this.setMode(initialMode, { silent: true });
    }
    if (initialCharacterId) {
      this.setSelected(initialCharacterId, { silent: true, playerIndex: 0 });
    }
    if (initialTrackId) {
      this.setSelectedTrack(initialTrackId, { silent: true });
    }
    if (this.overlay) this.overlay.hidden = false;
    if (this.cabinetFrame) this.cabinetFrame.classList.add('is-select-screen');
  }

  _isSplitScreenHidden() {
    if (typeof window === 'undefined') return false;
    if (document.body.classList.contains('is-native-android')) return true;
    return (
      window.innerWidth <= 720 ||
      (window.matchMedia('(pointer: coarse)').matches && window.innerHeight <= 540)
    );
  }

  setPlayerCount(count, { silent = false } = {}) {
    const next = !this._isSplitScreenHidden() && count === 2 ? 2 : 1;
    this.playerCount = next;
    this.readyStates = [false, false];
    this._activeMouseSlot = 0;

    if (next === 2) {
      this.selectedMode = GAME_MODES.SINGLE_RACE;
    }

    for (const btn of this.playerCountButtons) {
      const selected = Number(btn.dataset.players) === next;
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-checked', String(selected));
    }

    if (this.overlay) {
      this.overlay.classList.toggle('is-2p-mode', next === 2);
    }

    this._syncModeUI();
    this._syncCardBadges();

    if (!silent && this.onModeChange) {
      this.onModeChange(this.selectedMode, this.playerCount);
    }
  }

  _isInteractionLocked() {
    return performance.now() < this._interactLockedUntil;
  }

  /**
   * Impede que um gesto de arrastar/rolar horizontalmente no carrossel (touch)
   * dispare um clique acidental no card sob o dedo ao soltar.
   */
  _bindCarouselTouchGuard(container) {
    if (!container) return;
    const state = { startX: 0, startY: 0, dragged: false, pointerId: null };
    this._carouselDragState.set(container, state);

    container.addEventListener(
      'pointerdown',
      (event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        state.pointerId = event.pointerId;
        state.startX = event.clientX;
        state.startY = event.clientY;
        state.dragged = false;
      },
      { passive: true },
    );

    container.addEventListener(
      'pointermove',
      (event) => {
        if (state.pointerId !== event.pointerId || state.dragged) return;
        const dx = Math.abs(event.clientX - state.startX);
        const dy = Math.abs(event.clientY - state.startY);
        if (dx > 10 || dy > 10) {
          state.dragged = true;
        }
      },
      { passive: true },
    );

    const clearPointer = (event) => {
      if (state.pointerId === event.pointerId) {
        state.pointerId = null;
      }
    };
    container.addEventListener('pointerup', clearPointer, { passive: true });
    container.addEventListener('pointercancel', clearPointer, { passive: true });
  }

  _wasCarouselDragged(container) {
    const state = container ? this._carouselDragState.get(container) : null;
    if (!state || !state.dragged) return false;
    state.dragged = false;
    return true;
  }

  _bindPlayerCountButtons() {
    for (const btn of this.playerCountButtons) {
      btn.addEventListener('click', () => {
        if (this._isInteractionLocked()) return;
        this.setPlayerCount(Number(btn.dataset.players));
        btn.blur();
      });
    }
  }

  setMode(mode, { silent = false } = {}) {
    const valid = mode === GAME_MODES.CHAMPIONSHIP ? GAME_MODES.CHAMPIONSHIP : GAME_MODES.SINGLE_RACE;
    const changed = this.selectedMode !== valid;
    this.selectedMode = valid;
    this._syncModeUI();

    if (changed && !silent && this.onModeChange) {
      this.onModeChange(this.selectedMode);
    }
  }

  _bindModeButtons() {
    for (const btn of this.modeButtons) {
      btn.addEventListener('click', () => {
        if (this._isInteractionLocked()) return;
        this.setMode(btn.dataset.mode);
      });
    }
  }

  _syncModeUI() {
    const is2P = this.playerCount === 2;
    const isChamp = !is2P && this.selectedMode === GAME_MODES.CHAMPIONSHIP;

    if (this.modeSelectorEl) {
      this.modeSelectorEl.hidden = is2P;
    }
    for (const btn of this.modeButtons) {
      const selected = btn.dataset.mode === this.selectedMode;
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-checked', String(selected));
    }
    if (this.trackSection) this.trackSection.hidden = isChamp;
    if (this.roadmapSection) this.roadmapSection.hidden = !isChamp;
    if (this.startBtn) {
      this.startBtn.textContent = is2P
        ? 'INICIAR DUELO 2P'
        : isChamp
          ? 'INICIAR CAMPEONATO'
          : 'INICIAR CORRIDA';
    }
    if (this.selectHintEl) {
      this.selectHintEl.innerHTML = is2P
        ? '<span class="hint-p1">P1:</span> <kbd>A</kbd><kbd>D</kbd> escolhe · <kbd>W</kbd>/<kbd>Q</kbd> pronto <span class="select-hint-sep">•</span> <span class="hint-p2">P2:</span> <kbd>←</kbd><kbd>→</kbd> escolhe · <kbd>↑</kbd>/<kbd>ENTER</kbd> pronto <span class="select-hint-sep">•</span> <kbd>ESPAÇO</kbd> iniciar'
        : '<kbd>←</kbd><kbd>→</kbd> piloto <span class="select-hint-sep">•</span> <kbd>↑</kbd><kbd>↓</kbd> pista <span class="select-hint-sep">•</span> <kbd>ENTER</kbd> ou <kbd>ESPAÇO</kbd> correr';
    }
  }

  _buildChampionshipRoadmap() {
    if (!this.roadmapSteps) return;
    this.roadmapSteps.innerHTML = '';

    CHAMPIONSHIP_TRACK_ORDER.forEach((trackId, idx) => {
      const track = getTrackById(trackId);
      const li = document.createElement('li');
      li.className = 'roadmap-step';

      const bar = document.createElement('span');
      bar.className = 'roadmap-step-bar';
      const [c1, c2, c3] = track.previewColors || ['#2B1B4E', '#FF2E88', '#FF9E2C'];
      bar.style.background = `linear-gradient(90deg, ${c1}, ${c2}, ${c3})`;

      const num = document.createElement('span');
      num.className = 'roadmap-step-num';
      num.textContent = `ETAPA ${idx + 1}`;

      const name = document.createElement('span');
      name.className = 'roadmap-step-name';
      name.textContent = track.name;

      const diff = document.createElement('span');
      diff.className = 'roadmap-step-diff';
      diff.textContent = `${track.difficulty} • ${track.laps}V`;

      li.append(bar, num, name, diff);
      this.roadmapSteps.appendChild(li);
    });
  }

  refreshTracks() {
    this._buildTrackSelector();
  }

  hide() {
    this.isOpen = false;
    if (this.overlay) this.overlay.hidden = true;
    if (this.cabinetFrame) this.cabinetFrame.classList.remove('is-select-screen');
  }

  setSelected(characterId, { silent = false, scroll = true, playerIndex = 0 } = {}) {
    const selectedIdx = this.availableCharacters.findIndex((c) => c.id === characterId);
    if (selectedIdx < 0) return;

    const changed = this.selectedIds[playerIndex] !== characterId;
    this.selectedIds[playerIndex] = characterId;
    if (playerIndex === 0) {
      this.selectedId = characterId;
    }

    this._syncCardBadges();

    const selectedEntry = this._cards.get(characterId);
    if (this.pilotCounter) {
      this.pilotCounter.textContent =
        this.playerCount === 2
          ? `P1 & P2 (${this.availableCharacters.length} PILOTOS)`
          : `${selectedIdx + 1} / ${this.availableCharacters.length}`;
    }

    if (scroll && selectedEntry?.card) {
      selectedEntry.card.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }

    if (changed && !silent && this.onSelectChange) {
      this.onSelectChange(characterId, playerIndex);
    }
  }

  _syncCardBadges() {
    const is2P = this.playerCount === 2;
    const p1Id = this.selectedIds[0];
    const p2Id = this.selectedIds[1];

    for (const [id, entry] of this._cards.entries()) {
      const isP1 = id === p1Id;
      const isP2 = is2P && id === p2Id;
      entry.card.classList.toggle('is-selected', !is2P && isP1);
      entry.card.classList.toggle('is-p1-selected', is2P && isP1);
      entry.card.classList.toggle('is-p2-selected', is2P && isP2);
      entry.card.setAttribute('aria-selected', String(isP1 || isP2));

      if (entry.p1Tag) {
        entry.p1Tag.hidden = !(is2P && isP1);
        entry.p1Tag.textContent = this.readyStates[0] ? 'P1 ✓' : 'P1';
        entry.p1Tag.classList.toggle('is-ready', this.readyStates[0]);
      }
      if (entry.p2Tag) {
        entry.p2Tag.hidden = !(is2P && isP2);
        entry.p2Tag.textContent = this.readyStates[1] ? 'P2 ✓' : 'P2';
        entry.p2Tag.classList.toggle('is-ready', this.readyStates[1]);
      }
    }
  }

  setSelectedTrack(trackId, { silent = false, scroll = true } = {}) {
    const tracks = TrackStorage.listAll();
    const selectedIdx = tracks.findIndex((t) => t.id === trackId);
    if (selectedIdx < 0) return;

    const changed = this.selectedTrackId !== trackId;
    this.selectedTrackId = trackId;

    let selectedBtn = null;
    for (const [id, btn] of this._trackButtons.entries()) {
      const isSelected = id === this.selectedTrackId;
      btn.classList.toggle('is-selected', isSelected);
      btn.setAttribute('aria-checked', String(isSelected));
      if (isSelected) selectedBtn = btn;
    }

    if (this.trackCounter) {
      this.trackCounter.textContent = `${selectedIdx + 1} / ${tracks.length}`;
    }

    if (scroll && selectedBtn) {
      selectedBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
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
      this.onConfirm(
        this.selectedIds[0],
        this.selectedTrackId,
        this.selectedMode,
        this.playerCount,
        [...this.selectedIds],
      );
    }
  }

  _moveSelection(delta, playerIndex = 0) {
    if (this.availableCharacters.length < 2) return;
    const currentId = this.selectedIds[playerIndex] || this.selectedId;
    const idx = this.availableCharacters.findIndex((c) => c.id === currentId);
    const nextIdx = (idx + delta + this.availableCharacters.length) % this.availableCharacters.length;
    this.readyStates[playerIndex] = false;
    this.setSelected(this.availableCharacters[nextIdx].id, { playerIndex });
  }

  _togglePlayerReady(playerIndex) {
    this.readyStates[playerIndex] = !this.readyStates[playerIndex];
    this._syncCardBadges();
    if (this.readyStates[0] && this.readyStates[1]) {
      this.confirm();
    }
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

    if (this.playerCount === 2) {
      // P1: A/D navega, W ou Q confirma/alterna pronto
      if (event.code === 'KeyA') {
        event.preventDefault();
        this._moveSelection(-1, 0);
      } else if (event.code === 'KeyD') {
        event.preventDefault();
        this._moveSelection(1, 0);
      } else if (event.code === 'KeyW' || event.code === 'KeyQ') {
        event.preventDefault();
        this._togglePlayerReady(0);
      }
      // P2: Setas Esquerda/Direita navega, Seta Cima ou Enter confirma/alterna pronto
      else if (event.code === 'ArrowLeft') {
        event.preventDefault();
        this._moveSelection(-1, 1);
      } else if (event.code === 'ArrowRight') {
        event.preventDefault();
        this._moveSelection(1, 1);
      } else if (event.code === 'ArrowUp' || event.code === 'Enter') {
        event.preventDefault();
        this._togglePlayerReady(1);
      } else if (event.code === 'ArrowDown' || event.code === 'KeyS') {
        event.preventDefault();
        this._moveTrackSelection(1);
      } else if (event.code === 'Space') {
        event.preventDefault();
        this.confirm();
      }
      return;
    }

    if (event.code === 'ArrowLeft' || event.code === 'KeyA') {
      event.preventDefault();
      this._moveSelection(-1, 0);
    } else if (event.code === 'ArrowRight' || event.code === 'KeyD') {
      event.preventDefault();
      this._moveSelection(1, 0);
    } else if (event.code === 'ArrowUp' || event.code === 'KeyW') {
      event.preventDefault();
      if (this.selectedMode === GAME_MODES.SINGLE_RACE) {
        this._moveTrackSelection(-1);
      }
    } else if (event.code === 'ArrowDown' || event.code === 'KeyS') {
      event.preventDefault();
      if (this.selectedMode === GAME_MODES.SINGLE_RACE) {
        this._moveTrackSelection(1);
      }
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

      btn.addEventListener('click', (event) => {
        if (this._isInteractionLocked() || this._wasCarouselDragged(this.tracksGrid)) {
          event.preventDefault();
          return;
        }
        // Não desloca o carrossel sob o dedo ao tocar diretamente no card
        this.setSelectedTrack(track.id, { scroll: false });
      });

      this.tracksGrid.appendChild(btn);
      this._trackButtons.set(track.id, btn);
    }

    const activeIdx = Math.max(0, tracks.findIndex((t) => t.id === this.selectedTrackId));
    if (this.trackCounter) {
      this.trackCounter.textContent = `${activeIdx + 1} / ${tracks.length}`;
    }
    const activeBtn = this._trackButtons.get(this.selectedTrackId);
    if (activeBtn) {
      requestAnimationFrame(() => {
        activeBtn.scrollIntoView({ behavior: 'auto', inline: 'center', block: 'nearest' });
      });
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

      const p1Tag = document.createElement('span');
      p1Tag.className = 'char-player-tag char-player-tag--p1';
      p1Tag.textContent = 'P1';
      p1Tag.hidden = true;
      card.appendChild(p1Tag);

      const p2Tag = document.createElement('span');
      p2Tag.className = 'char-player-tag char-player-tag--p2';
      p2Tag.textContent = 'P2';
      p2Tag.hidden = true;
      card.appendChild(p2Tag);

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

        card.addEventListener('click', (event) => {
          if (this._isInteractionLocked() || this._wasCarouselDragged(this.grid)) {
            event.preventDefault();
            return;
          }
          if (this.playerCount === 2) {
            const slot = this._activeMouseSlot;
            this.readyStates[slot] = true;
            this.setSelected(char.id, { playerIndex: slot, scroll: false });
            this._activeMouseSlot = slot === 0 ? 1 : 0;
          } else if (this.selectedId === char.id) {
            this.confirm();
          } else {
            // Não desloca o carrossel sob o dedo ao tocar diretamente no card
            this.setSelected(char.id, { playerIndex: 0, scroll: false });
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
      this._cards.set(char.id, { card, faceCanvas, carCanvas, p1Tag, p2Tag });
    }

    const activeIdx = Math.max(
      0,
      this.availableCharacters.findIndex((c) => c.id === this.selectedId),
    );
    if (this.pilotCounter) {
      this.pilotCounter.textContent = `${activeIdx + 1} / ${this.availableCharacters.length}`;
    }
    const activeEntry = this._cards.get(this.selectedId);
    if (activeEntry?.card) {
      requestAnimationFrame(() => {
        activeEntry.card.scrollIntoView({ behavior: 'auto', inline: 'center', block: 'nearest' });
      });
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
