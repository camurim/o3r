import { getAvailableCharacters, getCharacterById } from '../config/characters.js';
import { fetchServerInfo } from '../engine/LanSession.js';
import {
  buildLanJoinDeepLink,
  parseLanJoinPayload,
  renderQrToCanvas,
  scanLanQrCode,
} from '../engine/QrManager.js';
import { TrackStorage } from '../engine/TrackStorage.js';

const LAST_LAN_ADDR_KEY = 'o3r_last_lan_address';

/**
 * LanLobbyController — Gerencia o modal de Multiplayer LAN (Wi-Fi) com QR Code,
 * entrada por IP:PORTA, seleção sincronizada de pilotos/pista e início de corrida.
 */
export class LanLobbyController {
  constructor({
    onHostRoom,
    onJoinRoom,
    onLeaveRoom,
    onHostConfigChange,
    onClientSelectChange,
    onStartLanRace,
    onClose,
  } = {}) {
    this.overlay = document.getElementById('lan-lobby-overlay');
    this.closeBtn = document.getElementById('lan-close-btn');
    this.statusEl = document.getElementById('lan-status-msg');

    // Phase 1: Choose role
    this.chooseView = document.getElementById('lan-choose-view');
    this.hostBtn = document.getElementById('lan-host-btn');
    this.hostNoteEl = document.getElementById('lan-host-note');
    this.scanQrBtn = document.getElementById('lan-scan-qr-btn');
    this.addrInput = document.getElementById('lan-address-input');
    this.joinBtn = document.getElementById('lan-join-btn');

    // Phase 2: Active Room
    this.roomView = document.getElementById('lan-room-view');
    this.qrPanel = document.getElementById('lan-qr-panel');
    this.qrCanvas = document.getElementById('lan-qr-canvas');
    this.roomAddrText = document.getElementById('lan-room-addr');
    this.peerBadge = document.getElementById('lan-peer-badge');
    this.roleTitle = document.getElementById('lan-room-role-title');

    this.p1Select = document.getElementById('lan-p1-select');
    this.p2Select = document.getElementById('lan-p2-select');
    this.trackSelect = document.getElementById('lan-track-select');
    this.p2ReadyBadge = document.getElementById('lan-p2-ready-badge');

    this.startRaceBtn = document.getElementById('lan-start-race-btn');
    this.clientReadyBtn = document.getElementById('lan-client-ready-btn');
    this.leaveBtn = document.getElementById('lan-leave-btn');

    this.onHostRoom = onHostRoom;
    this.onJoinRoom = onJoinRoom;
    this.onLeaveRoom = onLeaveRoom;
    this.onHostConfigChange = onHostConfigChange;
    this.onClientSelectChange = onClientSelectChange;
    this.onStartLanRace = onStartLanRace;
    this.onClose = onClose;

    this.isOpen = false;
    this.role = null; // 'host' | 'client' | null
    this.peerConnected = false;
    this.clientReady = false;
    this.serverInfo = null;

    this._populateSelectors();
    this._restoreLastAddress();
    this._bindEvents();
  }

  _populateSelectors() {
    const chars = getAvailableCharacters();
    const fillChars = (selectEl, defaultIdx) => {
      if (!selectEl) return;
      selectEl.innerHTML = '';
      for (const c of chars) {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = `${c.name} (${c.carName})`;
        selectEl.appendChild(opt);
      }
      if (chars[defaultIdx]) {
        selectEl.value = chars[defaultIdx].id;
      }
    };
    fillChars(this.p1Select, 0);
    fillChars(this.p2Select, Math.min(1, chars.length - 1));
    this.refreshTracks();
  }

  refreshTracks() {
    if (!this.trackSelect) return;
    const prev = this.trackSelect.value;
    this.trackSelect.innerHTML = '';
    const tracks = TrackStorage.listAll();
    for (const t of tracks) {
      const opt = document.createElement('option');
      opt.value = t.id;
      opt.textContent = `${t.isCustom ? '★ ' : ''}${t.name} (${t.difficulty})`;
      this.trackSelect.appendChild(opt);
    }
    if (prev && tracks.some((t) => t.id === prev)) {
      this.trackSelect.value = prev;
    }
  }

  _restoreLastAddress() {
    if (!this.addrInput) return;
    try {
      const saved = window.localStorage.getItem(LAST_LAN_ADDR_KEY);
      if (saved) {
        this.addrInput.value = saved;
      }
    } catch {
      // Ignora restrições de storage
    }
  }

  _saveLastAddress(addr) {
    try {
      if (addr) {
        window.localStorage.setItem(LAST_LAN_ADDR_KEY, addr);
      }
    } catch {
      // Ignora
    }
  }

  _bindEvents() {
    this.closeBtn?.addEventListener('click', () => {
      this.hide();
      this.onClose?.();
    });

    this.hostBtn?.addEventListener('click', () => {
      this.setStatus('Criando sala LAN...', 'info');
      this.onHostRoom?.();
    });

    this.joinBtn?.addEventListener('click', () => {
      const raw = this.addrInput?.value?.trim() || '';
      const addr = parseLanJoinPayload(raw);
      if (!addr) {
        this.setStatus('Informe um endereço válido (ex: 192.168.1.15:8090).', 'error');
        return;
      }
      this._saveLastAddress(addr);
      this.setStatus(`Conectando a ${addr}...`, 'info');
      this.onJoinRoom?.(addr);
    });

    this.addrInput?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        this.joinBtn?.click();
      }
    });

    this.scanQrBtn?.addEventListener('click', async () => {
      this.setStatus('Abrindo leitor de QR Code...', 'info');
      const { address, error } = await scanLanQrCode();
      if (!address) {
        this.setStatus(error || 'Leitura de QR Code cancelada.', 'warn');
        return;
      }
      if (this.addrInput) this.addrInput.value = address;
      this._saveLastAddress(address);
      this.setStatus(`QR Code lido! Conectando a ${address}...`, 'info');
      this.onJoinRoom?.(address);
    });

    this.p1Select?.addEventListener('change', () => {
      if (this.role === 'host') {
        this.onHostConfigChange?.(this.getRoomConfig());
      }
    });

    this.trackSelect?.addEventListener('change', () => {
      if (this.role === 'host') {
        this.onHostConfigChange?.(this.getRoomConfig());
      }
    });

    this.p2Select?.addEventListener('change', () => {
      if (this.role === 'client') {
        this.onClientSelectChange?.({
          p2CharId: this.p2Select.value,
          ready: this.clientReady,
        });
      }
    });

    this.clientReadyBtn?.addEventListener('click', () => {
      if (this.role !== 'client') return;
      this.clientReady = !this.clientReady;
      this._syncRoomControls();
      this.onClientSelectChange?.({
        p2CharId: this.p2Select?.value || getAvailableCharacters()[0].id,
        ready: this.clientReady,
      });
    });

    this.startRaceBtn?.addEventListener('click', () => {
      if (this.role !== 'host' || !this.peerConnected) return;
      this.onStartLanRace?.(this.getRoomConfig());
    });

    this.leaveBtn?.addEventListener('click', () => {
      this.onLeaveRoom?.();
      this.showChooseView();
    });
  }

  getRoomConfig() {
    const fallbackP1 = getAvailableCharacters()[0]?.id || 'dick_bigodista';
    const fallbackP2 = getAvailableCharacters()[1]?.id || fallbackP1;
    return {
      p1CharId: this.p1Select?.value || fallbackP1,
      p2CharId: this.p2Select?.value || fallbackP2,
      trackId: this.trackSelect?.value || TrackStorage.listAll()[0]?.id || 'rodovia_expediente',
      clientReady: this.clientReady,
    };
  }

  async show({ prefillAddress = '' } = {}) {
    this.isOpen = true;
    this.refreshTracks();
    if (prefillAddress && this.addrInput) {
      this.addrInput.value = prefillAddress;
    }
    if (this.overlay) this.overlay.hidden = false;
    this.showChooseView();

    this.serverInfo = await fetchServerInfo();
    if (this.hostBtn && this.hostNoteEl) {
      if (this.serverInfo) {
        this.hostBtn.disabled = false;
        this.hostNoteEl.textContent = `Servidor pronto em ${this.serverInfo.ip}:${this.serverInfo.port}`;
      } else {
        this.hostBtn.disabled = true;
        this.hostNoteEl.textContent =
          'Para criar sala (Host), abra o executável Desktop/Servidor O3R na rede Wi-Fi. No celular, use "Ler QR Code" ou digite o IP do Host.';
      }
    }
  }

  hide() {
    this.isOpen = false;
    if (this.overlay) this.overlay.hidden = true;
  }

  showChooseView(statusMsg = '', statusTone = 'info') {
    this.role = null;
    this.peerConnected = false;
    this.clientReady = false;
    if (this.chooseView) this.chooseView.hidden = false;
    if (this.roomView) this.roomView.hidden = true;
    this.setStatus(statusMsg, statusTone);
  }

  async showHostRoom(hostUrl, initialConfig = null) {
    this.role = 'host';
    this.peerConnected = false;
    this.clientReady = false;
    if (initialConfig) {
      this.applyRoomSync(initialConfig);
    }
    if (this.chooseView) this.chooseView.hidden = true;
    if (this.roomView) this.roomView.hidden = false;
    if (this.qrPanel) this.qrPanel.hidden = false;
    if (this.roleTitle) this.roleTitle.textContent = 'SALA LAN — VOCÊ É O P1 (HOST)';

    const displayAddr = parseLanJoinPayload(hostUrl) || hostUrl;
    if (this.roomAddrText) {
      this.roomAddrText.textContent = displayAddr;
    }

    const deepLink = buildLanJoinDeepLink(hostUrl);
    if (this.qrCanvas) {
      try {
        await renderQrToCanvas(this.qrCanvas, deepLink, 168);
      } catch {
        // Ignora falha de renderização do QR
      }
    }

    this._syncRoomControls();
    this.setStatus('Sala criada! Peça ao P2 para ler o QR Code ou digitar o endereço.', 'info');
  }

  showClientRoom(address) {
    this.role = 'client';
    this.peerConnected = true;
    this.clientReady = false;
    if (this.chooseView) this.chooseView.hidden = true;
    if (this.roomView) this.roomView.hidden = false;
    if (this.qrPanel) this.qrPanel.hidden = true;
    if (this.roleTitle) this.roleTitle.textContent = `SALA LAN — VOCÊ É O P2 (${address})`;
    this._syncRoomControls();
    this.setStatus('Conectado ao Host! Escolha seu piloto e clique em PRONTO.', 'success');
  }

  setPeerConnected(connected) {
    this.peerConnected = Boolean(connected);
    if (!connected) {
      this.clientReady = false;
    }
    this._syncRoomControls();
    if (this.role === 'host') {
      this.setStatus(
        connected
          ? 'Jogador 2 conectado! Ajuste pista/piloto e clique em INICIAR CORRIDA LAN.'
          : 'Jogador 2 saiu da sala. Aguardando nova conexão...',
        connected ? 'success' : 'warn',
      );
    }
  }

  applyRoomSync({ p1CharId, p2CharId, trackId, clientReady } = {}) {
    if (p1CharId && this.p1Select) this.p1Select.value = getCharacterById(p1CharId).id;
    if (p2CharId && this.p2Select) this.p2Select.value = getCharacterById(p2CharId).id;
    if (trackId && this.trackSelect) {
      if (Array.from(this.trackSelect.options).some((o) => o.value === trackId)) {
        this.trackSelect.value = trackId;
      }
    }
    if (typeof clientReady === 'boolean') {
      this.clientReady = clientReady;
    }
    this._syncRoomControls();
  }

  _syncRoomControls() {
    const isHost = this.role === 'host';
    if (this.p1Select) this.p1Select.disabled = !isHost;
    if (this.trackSelect) this.trackSelect.disabled = !isHost;
    if (this.p2Select) this.p2Select.disabled = isHost;

    if (this.peerBadge) {
      this.peerBadge.textContent = this.peerConnected ? 'P2 CONECTADO ●' : 'AGUARDANDO P2...';
      this.peerBadge.classList.toggle('is-online', this.peerConnected);
    }

    if (this.p2ReadyBadge) {
      this.p2ReadyBadge.textContent = this.clientReady ? 'PRONTO ✓' : 'ESCOLHENDO...';
      this.p2ReadyBadge.classList.toggle('is-ready', this.clientReady);
    }

    if (this.startRaceBtn) {
      this.startRaceBtn.hidden = !isHost;
      this.startRaceBtn.disabled = !this.peerConnected;
      this.startRaceBtn.textContent = this.peerConnected
        ? 'INICIAR CORRIDA LAN'
        : 'AGUARDANDO P2...';
    }

    if (this.clientReadyBtn) {
      this.clientReadyBtn.hidden = isHost;
      this.clientReadyBtn.textContent = this.clientReady
        ? 'PRONTO ✓ (AGUARDANDO HOST)'
        : 'MARCAR COMO PRONTO';
      this.clientReadyBtn.classList.toggle('is-ready', this.clientReady);
    }
  }

  setStatus(message, tone = 'info') {
    if (!this.statusEl) return;
    this.statusEl.textContent = message || '';
    this.statusEl.dataset.tone = tone;
    this.statusEl.hidden = !message;
  }
}
