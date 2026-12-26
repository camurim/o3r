import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { BarcodeFormat, BarcodeScanner } from '@capacitor-mlkit/barcode-scanning';
import jsQR from 'jsqr';
import QRCode from 'qrcode';

/**
 * QrManager — Geração e leitura de QR Code + Deep Link (`o3r://join?ip=...`)
 * para entrada rápida em salas LAN no Android (ML Kit), Desktop e Navegador (jsQR).
 */

/**
 * Extrai host:porta conectável a partir de um QR Code ou URL de deep link.
 * Aceita:
 *  - o3r://join?ip=192.168.1.15:8090
 *  - http://192.168.1.15:8090
 *  - ws://192.168.1.15:8090/ws
 *  - 192.168.1.15:8090
 */
export function parseLanJoinPayload(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;

  if (trimmed.toLowerCase().startsWith('o3r://')) {
    try {
      const normalized = trimmed.replace(/^o3r:\/\//i, 'http://');
      const parsed = new URL(normalized);
      const ipParam = parsed.searchParams.get('ip') || parsed.searchParams.get('host');
      if (ipParam && ipParam.trim()) {
        return ipParam.trim();
      }
    } catch {
      const match = trimmed.match(/[?&](?:ip|host)=([^&]+)/i);
      if (match && match[1]) {
        return decodeURIComponent(match[1]).trim();
      }
    }
    return null;
  }

  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('ws://') ||
    trimmed.startsWith('wss://')
  ) {
    try {
      const u = new URL(trimmed);
      if (u.hostname) {
        return u.port ? `${u.hostname}:${u.port}` : u.hostname;
      }
    } catch {
      return trimmed;
    }
  }

  if (/^[a-zA-Z0-9.-]+(?::\d{2,5})?$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

/**
 * Constrói a URL de Deep Link (`o3r://join?ip=<host:porta>`) usada no QR Code.
 */
export function buildLanJoinDeepLink(hostUrl) {
  const addr = parseLanJoinPayload(hostUrl) || String(hostUrl || '').trim();
  return `o3r://join?ip=${encodeURIComponent(addr)}`;
}

/**
 * Desenha o QR Code nítido diretamente em um canvas (ou cria um novo).
 */
export async function renderQrToCanvas(canvas, payload, size = 188) {
  const target = canvas || document.createElement('canvas');
  await QRCode.toCanvas(target, payload, {
    width: size,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#140b29',
      light: '#ffffff',
    },
  });
  return target;
}

/**
 * Fallback de leitor QR via câmera Web (`getUserMedia` + `jsQR`) no navegador/desktop.
 */
function scanQrViaWebCamera() {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      resolve(null);
      return;
    }

    const overlay = document.createElement('div');
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:10000;background:rgba(14,7,30,0.95);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:18px;font-family:"Chakra Petch",sans-serif;color:#fff7ef;';

    const title = document.createElement('div');
    title.textContent = '📷 APONTE A CÂMERA PARA O QR CODE DA SALA LAN';
    title.style.cssText =
      'font-family:"Russo One",sans-serif;font-size:15px;letter-spacing:0.08em;color:#FF9E2C;text-align:center;';

    const videoWrap = document.createElement('div');
    videoWrap.style.cssText =
      'position:relative;width:min(86vw,340px);aspect-ratio:1/1;border:3px solid #00D4FF;border-radius:14px;overflow:hidden;background:#000;box-shadow:0 0 28px rgba(0,212,255,0.45);';

    const video = document.createElement('video');
    video.setAttribute('playsinline', 'true');
    video.muted = true;
    video.style.cssText = 'width:100%;height:100%;object-fit:cover;';
    videoWrap.appendChild(video);

    const status = document.createElement('div');
    status.textContent = 'Abrindo câmera...';
    status.style.cssText = 'font-size:12px;color:#c2b2e0;text-align:center;';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.textContent = '✕ CANCELAR';
    cancelBtn.style.cssText =
      'padding:10px 24px;border-radius:8px;border:2px solid #FF2E88;background:#2B1B4E;color:#fff;font-family:"Russo One",sans-serif;font-size:13px;letter-spacing:0.08em;cursor:pointer;';

    overlay.append(title, videoWrap, status, cancelBtn);
    document.body.appendChild(overlay);

    let stream = null;
    let rafId = 0;
    let finished = false;
    const decodeCanvas = document.createElement('canvas');
    const decodeCtx = decodeCanvas.getContext('2d', { willReadFrequently: true });

    const cleanup = (result) => {
      if (finished) return;
      finished = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
      }
      overlay.remove();
      resolve(result);
    };

    cancelBtn.addEventListener('click', () => cleanup(null));

    const scanFrame = () => {
      if (finished) return;
      if (video.readyState >= video.HAVE_ENOUGH_DATA && decodeCtx) {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (vw > 0 && vh > 0) {
          decodeCanvas.width = vw;
          decodeCanvas.height = vh;
          decodeCtx.drawImage(video, 0, 0, vw, vh);
          const imageData = decodeCtx.getImageData(0, 0, vw, vh);
          const code = jsQR(imageData.data, vw, vh, { inversionAttempts: 'dontInvert' });
          if (code && code.data) {
            const addr = parseLanJoinPayload(code.data);
            if (addr) {
              cleanup(addr);
              return;
            }
            status.textContent = 'QR detectado, mas não é um endereço LAN do O3R.';
          }
        }
      }
      rafId = requestAnimationFrame(scanFrame);
    };

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then((mediaStream) => {
        if (finished) {
          for (const t of mediaStream.getTracks()) t.stop();
          return;
        }
        stream = mediaStream;
        video.srcObject = mediaStream;
        status.textContent = 'Procurando QR Code...';
        void video.play().then(() => {
          rafId = requestAnimationFrame(scanFrame);
        });
      })
      .catch(() => {
        status.textContent = 'Câmera indisponível ou permissão negada.';
        window.setTimeout(() => cleanup(null), 1100);
      });
  });
}

/**
 * Abre o leitor de QR Code nativo (@capacitor-mlkit/barcode-scanning) no Android
 * ou o fallback via câmera web (`getUserMedia` + `jsQR`) no navegador/desktop.
 */
export async function scanLanQrCode() {
  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await BarcodeScanner.requestPermissions();
      if (perm.camera !== 'granted' && perm.camera !== 'limited') {
        return { address: null, error: 'Permissão de câmera negada no Android.' };
      }
      const { barcodes } = await BarcodeScanner.scan({
        formats: [BarcodeFormat.QrCode],
      });
      for (const b of barcodes) {
        const raw = b.rawValue || b.displayValue || '';
        const addr = parseLanJoinPayload(raw);
        if (addr) {
          return { address: addr };
        }
      }
      return { address: null, error: 'Nenhum QR Code válido do O3R detectado.' };
    } catch {
      const webAddr = await scanQrViaWebCamera();
      return {
        address: webAddr,
        error: webAddr ? undefined : 'Não foi possível ler o QR Code.',
      };
    }
  }

  const webAddr = await scanQrViaWebCamera();
  return {
    address: webAddr,
    error: webAddr ? undefined : 'Leitura de QR cancelada ou câmera indisponível.',
  };
}

/**
 * Registra listener de Deep Link (`o3r://join?ip=...`) via `@capacitor/app`
 * e também verifica query string `?ip=` / `?join=` na URL do navegador.
 */
export function registerLanDeepLinkListener(onJoinAddress) {
  const handleRawUrl = (url) => {
    if (!url) return;
    const addr = parseLanJoinPayload(url);
    if (addr) {
      onJoinAddress(addr);
    }
  };

  if (typeof window !== 'undefined' && window.location.search) {
    const params = new URLSearchParams(window.location.search);
    const param = params.get('ip') || params.get('join');
    if (param) {
      handleRawUrl(param);
    }
  }

  if (Capacitor.isNativePlatform()) {
    void App.getLaunchUrl()
      .then((launch) => handleRawUrl(launch?.url))
      .catch(() => {});

    void App.addListener('appUrlOpen', (event) => {
      handleRawUrl(event.url);
    }).catch(() => {});
  }
}
