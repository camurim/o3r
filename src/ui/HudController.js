/**
 * HudController — Controla o HUD arcade retrô sobreposto ao canvas,
 * atualizando o DOM apenas quando os valores mudam.
 */
const LED_COUNT = 16;

export class HudController {
  constructor({ onToggleMute, onRestart } = {}) {
    this.el = {
      speed: document.getElementById('hud-speed'),
      gear: document.getElementById('hud-gear'),
      rpmBars: document.getElementById('hud-rpm-bars'),
      pos: document.getElementById('hud-pos'),
      score: document.getElementById('hud-score'),
      lap: document.getElementById('hud-lap'),
      timerBox: document.getElementById('hud-timer-box'),
      timeRemaining: document.getElementById('hud-time-remaining'),
      checkpointBanner: document.getElementById('hud-checkpoint-banner'),
      checkpointBonus: document.getElementById('hud-checkpoint-bonus'),
      speechBubble: document.getElementById('hud-speech-bubble'),
      speechText: document.getElementById('hud-speech-text'),
      muteBtn: document.getElementById('hud-mute-btn'),
      muteIcon: document.getElementById('hud-mute-icon'),
      muteLabel: document.getElementById('hud-mute-label'),
      timeOver: document.getElementById('hud-timeover'),
      finalScore: document.getElementById('hud-final-score'),
      restartBtn: document.getElementById('hud-restart-btn'),
      fps: document.getElementById('hud-fps'),
      status: document.getElementById('hud-status'),
    };

    this._cache = {};
    this._ledElements = this._buildLedScale();

    if (this.el.muteBtn && onToggleMute) {
      this.el.muteBtn.addEventListener('click', () => {
        const isMuted = onToggleMute();
        this.setMutedState(isMuted);
        this.el.muteBtn.blur();
      });
    }

    if (this.el.restartBtn && onRestart) {
      this.el.restartBtn.addEventListener('click', () => {
        onRestart();
        this.el.restartBtn.blur();
      });
    }
  }

  setMutedState(isMuted) {
    if (!this.el.muteBtn) return;
    this.el.muteBtn.classList.toggle('is-muted', isMuted);
    this.el.muteBtn.setAttribute('aria-pressed', String(isMuted));
    if (this.el.muteIcon) this.el.muteIcon.textContent = isMuted ? '🔇' : '🔊';
    if (this.el.muteLabel) this.el.muteLabel.textContent = isMuted ? 'MUTED' : 'SFX ON';
  }

  update(player, fps) {
    // Velocímetro, Marcha, Posição, Placar, Volta e FPS
    this._setText('speed', String(player.speedKmh).padStart(3, '0'));
    this._setText('gear', String(player.gear));
    this._setText('pos', `${player.racePosition}º`);
    this._setText('score', String(player.score).padStart(6, '0'));
    this._setText('lap', String(player.lap));
    this._setText('fps', `${fps} FPS`);

    // Cronômetro OutRun (tempo restante)
    const displayTime = Math.ceil(player.timeRemaining);
    this._setText('timeRemaining', String(displayTime).padStart(2, '0'));
    const isLowTime = player.raceStarted && player.timeRemaining <= 10 && !player.isTimeOver;
    if (this._cache.isLowTime !== isLowTime && this.el.timerBox) {
      this._cache.isLowTime = isLowTime;
      this.el.timerBox.classList.toggle('is-low', isLowTime);
    }

    // Banner temporário de Checkpoint (+Xs)
    const showCheckpoint = player.checkpointFlashTimer > 0;
    if (this._cache.showCheckpoint !== showCheckpoint && this.el.checkpointBanner) {
      this._cache.showCheckpoint = showCheckpoint;
      this.el.checkpointBanner.classList.toggle('is-visible', showCheckpoint);
    }
    if (showCheckpoint) {
      this._setText('checkpointBonus', `+${player.lastCheckpointBonus}s`);
    }

    // Barra visual dinâmica de 16 LEDs (acompanha RPM da marcha + velocidade)
    const litCount = Math.round(player.gearRpm * LED_COUNT);
    if (this._cache.litCount !== litCount) {
      this._cache.litCount = litCount;
      for (let i = 0; i < this._ledElements.length; i++) {
        this._ledElements[i].classList.toggle('is-lit', i < litCount);
      }
    }

    // Balão de fala cômico (1.5s quando o jogador olha para trás)
    const showSpeech = player.isTaunting && Boolean(player.tauntQuote);
    if (showSpeech) {
      this._setText('speechText', player.tauntQuote);
    }
    if (this._cache.showSpeech !== showSpeech && this.el.speechBubble) {
      this._cache.showSpeech = showSpeech;
      this.el.speechBubble.classList.toggle('is-visible', showSpeech);
    }

    // Overlay de Time Over
    if (this._cache.isTimeOver !== player.isTimeOver && this.el.timeOver) {
      this._cache.isTimeOver = player.isTimeOver;
      this.el.timeOver.hidden = !player.isTimeOver;
      if (player.isTimeOver) {
        this._setText('finalScore', String(player.score).padStart(6, '0'));
      }
    }

    // Badge de status no cabeçalho
    let statusText = 'READY';
    let statusClass = 'hud-badge';
    if (player.isTimeOver) {
      statusText = 'TIME OVER';
      statusClass = 'hud-badge hud-badge--danger';
    } else if (player.crashTimer > 0) {
      statusText = 'CRASH!';
      statusClass = 'hud-badge hud-badge--danger';
    } else if (player.isTaunting) {
      statusText = 'TAUNT!';
      statusClass = 'hud-badge hud-badge--turbo';
    } else if (player.isOffRoad && player.speed > 0) {
      statusText = 'OFF-ROAD';
      statusClass = 'hud-badge hud-badge--warn';
    } else if (player.isBraking) {
      statusText = 'BRAKE';
      statusClass = 'hud-badge hud-badge--danger';
    } else if (player.speedPercent > 0.85) {
      statusText = 'MAX SPEED';
      statusClass = 'hud-badge hud-badge--turbo';
    } else if (player.speed > 0) {
      statusText = 'RACING';
      statusClass = 'hud-badge hud-badge--active';
    }

    if (this._cache.status !== statusText && this.el.status) {
      this._cache.status = statusText;
      this.el.status.textContent = statusText;
      this.el.status.className = statusClass;
    }
  }

  _buildLedScale() {
    if (!this.el.rpmBars) return [];
    this.el.rpmBars.innerHTML = '';
    const leds = [];
    for (let i = 0; i < LED_COUNT; i++) {
      const led = document.createElement('span');
      let colorClass = 'led-cyan';
      if (i >= 13) colorClass = 'led-red';
      else if (i >= 10) colorClass = 'led-magenta';
      else if (i >= 6) colorClass = 'led-gold';

      led.className = `rpm-led ${colorClass}`;
      this.el.rpmBars.appendChild(led);
      leds.push(led);
    }
    return leds;
  }

  _setText(key, value) {
    if (this._cache[key] !== value && this.el[key]) {
      this._cache[key] = value;
      this.el[key].textContent = value;
    }
  }
}
