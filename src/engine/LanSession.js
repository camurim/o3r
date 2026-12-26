/**
 * LanSession — Cliente WebSocket modular para Multiplayer LAN (Host <-> Client) do O3R.
 * Compatível com Desktop (Go), Navegador Web e Android (Capacitor).
 */

export async function fetchServerInfo() {
  try {
    const res = await fetch('./api/info', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    if (data && typeof data.url === 'string' && typeof data.ip === 'string') {
      return data;
    }
  } catch {
    // Sem backend Go ativo (ex.: Android nativo ou hospedagem estática)
  }
  return null;
}

export function buildWsUrl(role, customAddress = '') {
  const trimmed = String(customAddress || '').trim();
  if (trimmed) {
    let normalized = trimmed;
    if (normalized.startsWith('http://')) {
      normalized = `ws://${normalized.slice('http://'.length)}`;
    } else if (normalized.startsWith('https://')) {
      normalized = `wss://${normalized.slice('https://'.length)}`;
    } else if (!normalized.startsWith('ws://') && !normalized.startsWith('wss://')) {
      normalized = `ws://${normalized}`;
    }
    normalized = normalized.replace(/\/+$/, '');
    if (!normalized.endsWith('/ws')) {
      normalized = `${normalized}/ws`;
    }
    return `${normalized}?role=${role}`;
  }

  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws?role=${role}`;
}

export class LanSession {
  constructor() {
    this.ws = null;
    this.role = null;
    this.peerConnected = false;
    this.hostUrl = '';
  }

  connect(role, { onMessage, onClose, onOpen } = {}, customAddress = '') {
    this.disconnect();
    this.role = role;
    this.peerConnected = false;

    const url = buildWsUrl(role, customAddress);
    let socket;
    try {
      socket = new WebSocket(url);
    } catch {
      this.role = null;
      onClose?.('Endereço LAN inválido. Use o formato IP:PORTA (ex: 192.168.1.10:8090).');
      return;
    }

    this.ws = socket;
    let notifiedClose = false;

    const finish = (reason) => {
      if (notifiedClose) return;
      notifiedClose = true;
      if (this.ws === socket) {
        this.ws = null;
        this.role = null;
        this.peerConnected = false;
      }
      onClose?.(reason);
    };

    socket.onopen = () => {
      onOpen?.();
    };

    socket.onmessage = (event) => {
      if (typeof event.data !== 'string') return;
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        // Ignora pacotes JSON malformados
        return;
      }

      if (msg.type === 'room_created' && msg.hostUrl) {
        this.hostUrl = msg.hostUrl;
      } else if (msg.type === 'peer_joined') {
        this.peerConnected = true;
      } else if (msg.type === 'peer_left') {
        this.peerConnected = false;
      }

      try {
        onMessage?.(msg);
      } catch (err) {
        console.error('[LanSession] Erro ao processar mensagem LAN:', msg?.type, err);
      }
    };

    socket.onerror = () => {
      finish('Não foi possível conectar ao servidor LAN.');
    };

    socket.onclose = () => {
      finish('Conexão LAN encerrada.');
    };
  }

  send(msg) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  isOpen() {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  disconnect() {
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      this.role = null;
      this.peerConnected = false;
      this.hostUrl = '';
      old.onopen = null;
      old.onclose = null;
      old.onerror = null;
      old.onmessage = null;
      if (old.readyState === WebSocket.OPEN || old.readyState === WebSocket.CONNECTING) {
        old.close();
      }
    }
  }
}
