import { FACE_STATES } from '../config/sprites.js';
import { MinimapRenderer } from './MinimapRenderer.js';
import { PortraitController } from './PortraitController.js';

/**
 * HudController — Controla o HUD arcade retrô sobreposto ao canvas,
 * atualizando o DOM apenas quando os valores mudam.
 */
const LED_COUNT = 16;
const FUEL_SEGMENTS = 10;

export class HudController {
  constructor({
    onToggleMute,
    onTogglePause,
    onResume,
    onRestart,
    onSwitchPilot,
    onBackToEditor,
    onNextRound,
  } = {}) {
    this.el = {
      speed: document.getElementById('hud-speed'),
      gear: document.getElementById('hud-gear'),
      rpmBars: document.getElementById('hud-rpm-bars'),
      fuelRow: document.getElementById('hud-fuel-row'),
      fuelBars: document.getElementById('hud-fuel-bars'),
      fuelPct: document.getElementById('hud-fuel-pct'),
      lowFuelTag: document.getElementById('hud-low-fuel-tag'),
      fuelPop: document.getElementById('hud-fuel-pop'),
      fuelAlert: document.getElementById('hud-fuel-alert'),
      nitroRow: document.getElementById('hud-nitro-row'),
      nitroPct: document.getElementById('hud-nitro-pct'),
      nitroSegs: [
        document.getElementById('hud-nitro-seg-1'),
        document.getElementById('hud-nitro-seg-2'),
        document.getElementById('hud-nitro-seg-3'),
      ],
      portraitPanel: document.getElementById('hud-portrait-panel'),
      pos: document.getElementById('hud-pos'),
      score: document.getElementById('hud-score'),
      lap: document.getElementById('hud-lap'),
      timerBox: document.getElementById('hud-timer-box'),
      timeRemaining: document.getElementById('hud-time-remaining'),
      checkpointBanner: document.getElementById('hud-checkpoint-banner'),
      checkpointBonus: document.getElementById('hud-checkpoint-bonus'),
      speechBubble: document.getElementById('hud-speech-bubble'),
      speechSpeaker: document.getElementById('hud-speech-speaker'),
      speechText: document.getElementById('hud-speech-text'),
      muteBtn: document.getElementById('hud-mute-btn'),
      muteIcon: document.getElementById('hud-mute-icon'),
      muteLabel: document.getElementById('hud-mute-label'),
      pauseBtn: document.getElementById('hud-pause-btn'),
      backEditorBtn: document.getElementById('hud-back-editor-btn'),
      changePilotBtn: document.getElementById('hud-change-pilot-btn'),
      pauseOverlay: document.getElementById('hud-pause-overlay'),
      pauseBadge: document.querySelector('#hud-pause-overlay .pause-badge'),
      pauseTitle: document.querySelector('#hud-pause-overlay .pause-title'),
      pauseContext: document.getElementById('hud-pause-context'),
      resumeBtn: document.getElementById('hud-resume-btn'),
      pauseRestartBtn: document.getElementById('hud-pause-restart-btn'),
      pauseEditorBtn: document.getElementById('hud-pause-editor-btn'),
      pauseTitleBtn: document.getElementById('hud-pause-title-btn'),
      timeOver: document.getElementById('hud-timeover'),
      endCard: document.getElementById('hud-end-card'),
      endBadge: document.getElementById('hud-end-badge'),
      endTitle: document.getElementById('hud-end-title'),
      endSub: document.getElementById('hud-end-sub'),
      finalPodium: document.getElementById('hud-final-podium'),
      finalTime: document.getElementById('hud-final-time'),
      finalScore: document.getElementById('hud-final-score'),
      standingsList: document.getElementById('hud-standings-list'),
      nextRoundBtn: document.getElementById('hud-next-round-btn'),
      restartBtn: document.getElementById('hud-restart-btn'),
      endEditorBtn: document.getElementById('hud-end-editor-btn'),
      switchPilotBtn: document.getElementById('hud-switch-pilot-btn'),
      fps: document.getElementById('hud-fps'),
      status: document.getElementById('hud-status'),
      brandSubtitle: document.getElementById('brand-subtitle'),
      trafficLight: document.getElementById('hud-traffic-light'),
      tlBulb1: document.getElementById('tl-bulb-1'),
      tlBulb2: document.getElementById('tl-bulb-2'),
      tlBulb3: document.getElementById('tl-bulb-3'),
      tlLabel: document.getElementById('tl-label'),
    };

    this.cabinetFrame = document.getElementById('cabinet-frame');
    this._cache = {};
    this._modalLockedUntil = 0;
    this._ledElements = this._buildLedScale();
    this._fuelSegElements = this._buildFuelSegments();
    this.portrait = new PortraitController();
    this.minimap = new MinimapRenderer();

    if (this.el.muteBtn && onToggleMute) {
      this.el.muteBtn.addEventListener('click', () => {
        const isMuted = onToggleMute();
        this.setMutedState(isMuted);
        this.el.muteBtn.blur();
      });
    }

    if (this.el.pauseBtn && onTogglePause) {
      this.el.pauseBtn.addEventListener('click', () => {
        onTogglePause();
        this.el.pauseBtn.blur();
      });
    }

    if (this.el.resumeBtn && onResume) {
      this.el.resumeBtn.addEventListener('click', () => {
        if (performance.now() < this._modalLockedUntil) return;
        onResume();
        this.el.resumeBtn.blur();
      });
    }

    if (onRestart) {
      const bindRestart = (btn) => {
        if (!btn) return;
        btn.addEventListener('click', () => {
          if (performance.now() < this._modalLockedUntil) return;
          onRestart();
          btn.blur();
        });
      };
      bindRestart(this.el.restartBtn);
      bindRestart(this.el.pauseRestartBtn);
    }

    if (onSwitchPilot) {
      const bindSwitch = (btn) => {
        if (!btn) return;
        btn.addEventListener('click', () => {
          if (btn !== this.el.changePilotBtn && performance.now() < this._modalLockedUntil) return;
          onSwitchPilot();
          btn.blur();
        });
      };
      bindSwitch(this.el.switchPilotBtn);
      bindSwitch(this.el.changePilotBtn);
      bindSwitch(this.el.pauseTitleBtn);
    }

    if (this.el.nextRoundBtn && onNextRound) {
      this.el.nextRoundBtn.addEventListener('click', () => {
        if (performance.now() < this._modalLockedUntil) return;
        onNextRound();
        this.el.nextRoundBtn.blur();
      });
    }

    if (onBackToEditor) {
      const bindEditor = (btn) => {
        if (!btn) return;
        btn.addEventListener('click', () => {
          if (btn !== this.el.backEditorBtn && performance.now() < this._modalLockedUntil) return;
          onBackToEditor();
          btn.blur();
        });
      };
      bindEditor(this.el.backEditorBtn);
      bindEditor(this.el.endEditorBtn);
      bindEditor(this.el.pauseEditorBtn);
    }
  }

  lockModalInteraction(ms = 240) {
    this._modalLockedUntil = performance.now() + ms;
  }

  setPaused(isPaused, contextText = '', { remotePausedBy = '' } = {}) {
    if (isPaused) {
      this.lockModalInteraction(240);
    }
    if (this.el.pauseOverlay) {
      this.el.pauseOverlay.hidden = !isPaused;
    }
    if (this.el.pauseBadge) {
      this.el.pauseBadge.textContent = remotePausedBy ? 'CORRIDA PAUSADA NA LAN' : 'JOGO PAUSADO';
    }
    if (this.el.pauseTitle) {
      this.el.pauseTitle.textContent = remotePausedBy ? `PAUSADO POR ${remotePausedBy}` : 'PAUSA';
    }
    if (isPaused && this.el.pauseContext) {
      this.el.pauseContext.textContent = remotePausedBy
        ? `Aguardando ${remotePausedBy} retomar (ou clique em Continuar)...`
        : contextText || this.el.pauseContext.textContent;
    }
    if (this.el.status && isPaused) {
      this._cache.status = 'PAUSED';
      this.el.status.textContent = 'PAUSED';
      this.el.status.className = 'hud-badge hud-badge--warn';
    }
  }

  setEditorTestMode(enabled) {
    const show = Boolean(enabled);
    if (this.el.backEditorBtn) this.el.backEditorBtn.hidden = !show;
    if (this.el.endEditorBtn) this.el.endEditorBtn.hidden = !show;
    if (this.el.pauseEditorBtn) this.el.pauseEditorBtn.hidden = !show;
  }

  setSplitScreenMode(enabled) {
    if (this.cabinetFrame) {
      this.cabinetFrame.classList.toggle('is-split-screen', Boolean(enabled));
    }
  }

  /**
   * Exibe o resultado do duelo 2P ('P1 VENCEU!' ou 'P2 VENCEU!'),
   * colocação geral de ambos no grid de 10 carros e seus tempos totais.
   */
  applyMultiplayerSummary(players, standings) {
    if (!players || players.length < 2) return;
    const [p1, p2] = players;
    const p1Rank = p1.finishRank ?? p1.racePosition;
    const p2Rank = p2.finishRank ?? p2.racePosition;

    let winner = null;
    if (p1Rank < p2Rank) winner = p1;
    else if (p2Rank < p1Rank) winner = p2;
    else if ((p1.totalDistance || 0) >= (p2.totalDistance || 0)) winner = p1;
    else winner = p2;

    const p1Won = winner === p1;
    const winnerLabel = p1Won ? 'P1 VENCEU!' : 'P2 VENCEU!';

    // Trava retrato do vencedor em WIN e do outro em LOSE
    p1.setFaceState(p1Won ? FACE_STATES.WIN : FACE_STATES.LOSE, 0);
    p2.setFaceState(p1Won ? FACE_STATES.LOSE : FACE_STATES.WIN, 0);

    if (this.el.timeOver) this.el.timeOver.hidden = false;
    if (this.el.endCard) {
      this.el.endCard.classList.add('is-win');
      this.el.endCard.classList.remove('is-world-tour-end');
    }
    if (this.el.endBadge) {
      this.el.endBadge.textContent = 'DUELO 2 JOGADORES • RESULTADO FINAL';
    }
    if (this.el.endTitle) {
      this.el.endTitle.textContent = winnerLabel;
    }
    if (this.el.endSub) {
      this.el.endSub.hidden = false;
      const t1 = this._formatRaceTime(p1.totalRaceTime || 0);
      const t2 = this._formatRaceTime(p2.totalRaceTime || 0);
      this.el.endSub.textContent = `P1 (${p1.characterName.toUpperCase()}): ${p1Rank}º • ${t1}   |   P2 (${p2.characterName.toUpperCase()}): ${p2Rank}º • ${t2}`;
    }
    if (this.el.finalPodium) this.el.finalPodium.hidden = true;
    if (this.el.nextRoundBtn) this.el.nextRoundBtn.hidden = true;
    if (this.el.restartBtn) {
      this.el.restartBtn.hidden = false;
      this.el.restartBtn.textContent = 'CORRER NOVAMENTE (R)';
    }
    if (this.el.switchPilotBtn) {
      this.el.switchPilotBtn.textContent = 'TROCAR PILOTO / MODO';
    }
    this._setText('finalTime', this._formatRaceTime(winner.totalRaceTime || 0));
    this._setText('finalScore', String(winner.score || 0).padStart(6, '0'));
    this._renderStandings(standings || p1.finalStandings || p2.finalStandings);
  }

  setCharacter(character) {
    if (!character) return;
    this._currentCarLabel = (character.carName || character.subtitle || '').toUpperCase();
    this.portrait.setCharacterName(character.name);
    if (this.el.speechSpeaker) {
      this.el.speechSpeaker.textContent = character.name.toUpperCase();
    }
    this._updateBrandSubtitle();
  }

  setTrack(trackConfig) {
    if (!trackConfig) return;
    this._currentTrackName = (trackConfig.name || '').toUpperCase();
    this._updateBrandSubtitle();
    if (trackConfig.segments) {
      this.minimap.setTrack(trackConfig);
    }
  }

  setChampionshipRoundInfo(roundInfo = null) {
    this._championshipRoundInfo = roundInfo;
    this._updateBrandSubtitle();
    if (!roundInfo && this.el.nextRoundBtn) {
      this.el.nextRoundBtn.hidden = true;
    }
  }

  applyChampionshipSummary(summary) {
    if (!summary) return;
    const isFinalCelebration = summary.isFinalRound && summary.qualified;
    const isAdvancing = summary.qualified && !summary.isFinalRound;

    if (this.el.endCard) {
      this.el.endCard.classList.toggle('is-win', summary.qualified);
      this.el.endCard.classList.toggle('is-world-tour-end', isFinalCelebration);
    }

    if (this.el.nextRoundBtn) {
      this.el.nextRoundBtn.hidden = !isAdvancing;
      if (isAdvancing) {
        const nextLabel = summary.nextTrackName
          ? `PRÓXIMA CORRIDA — ETAPA ${summary.round + 1}/${summary.totalRounds}: ${summary.nextTrackName.toUpperCase()}`
          : `PRÓXIMA CORRIDA (${summary.round + 1}/${summary.totalRounds})`;
        this.el.nextRoundBtn.textContent = nextLabel;
      }
    }

    if (this.el.restartBtn) {
      this.el.restartBtn.hidden = isAdvancing;
      if (isFinalCelebration) {
        this.el.restartBtn.textContent = 'NOVO CAMPEONATO (R)';
      } else if (!summary.qualified) {
        this.el.restartBtn.textContent = 'REINICIAR CAMPEONATO (R)';
      } else {
        this.el.restartBtn.textContent = 'CORRER NOVAMENTE (R)';
      }
    }

    if (this.el.switchPilotBtn) {
      this.el.switchPilotBtn.textContent = 'VOLTAR AO MENU';
    }

    if (isFinalCelebration) {
      // Etapa Final (5/5) concluída com Top 4 — Encerramento / Celebração do World Tour
      const isOverallChampion = Boolean(summary.champion?.isPlayer);
      if (this.el.endBadge) {
        this.el.endBadge.textContent = 'FIM DO WORLD TOUR!';
      }
      if (this.el.endTitle) {
        this.el.endTitle.textContent = isOverallChampion
          ? 'CAMPEÃO DO WORLD TOUR!'
          : `${summary.playerOverallPosition}º LUGAR NO WORLD TOUR!`;
      }
      if (this.el.endSub) {
        this.el.endSub.hidden = false;
        this.el.endSub.textContent = isOverallChampion
          ? `ETAPA 5/5: ${summary.playerPosition}º (+${summary.pointsEarned} PTS) • TOTAL: ${summary.playerTotalPoints} PTS`
          : `CAMPEÃO GERAL: ${summary.champion?.name} (${summary.champion?.points} PTS) • SEUS PONTOS: ${summary.playerTotalPoints} PTS`;
      }
      this._renderFinalPodium(summary.standings);
    } else if (summary.qualified) {
      // Etapas 1 a 4 — Classificado no Top 4
      if (this.el.endBadge) {
        this.el.endBadge.textContent = 'CLASSIFICADO PARA A PRÓXIMA ETAPA!';
      }
      if (this.el.endTitle) {
        this.el.endTitle.textContent = `${summary.playerPosition}º LUGAR • +${summary.pointsEarned} PTS`;
      }
      if (this.el.endSub) {
        this.el.endSub.hidden = false;
        this.el.endSub.textContent = `ETAPA ${summary.round}/${summary.totalRounds} (${summary.trackName.toUpperCase()}) • CLASSIFICAÇÃO GERAL DO CAMPEONATO`;
      }
      if (this.el.finalPodium) this.el.finalPodium.hidden = true;
    } else {
      // Etapas 1 a 5 — Eliminado (5º ou abaixo / Time Over)
      if (this.el.endBadge) {
        this.el.endBadge.textContent = 'ELIMINADO NO CAMPEONATO';
      }
      if (this.el.endTitle) {
        this.el.endTitle.textContent = summary.isTimeOver
          ? `TIME OVER! (${summary.playerPosition}º)`
          : `${summary.playerPosition}º LUGAR • ELIMINADO`;
      }
      if (this.el.endSub) {
        this.el.endSub.hidden = false;
        this.el.endSub.textContent = `ETAPA ${summary.round}/${summary.totalRounds} (${summary.trackName.toUpperCase()}) • NECESSÁRIO TOP 4 PARA AVANÇAR (+${summary.pointsEarned} PTS)`;
      }
      if (this.el.finalPodium) this.el.finalPodium.hidden = true;
    }

    if (summary.standings?.length) {
      this._renderStandings(summary.standings, { showPoints: true });
    }
  }

  _renderFinalPodium(standings) {
    const container = this.el.finalPodium;
    if (!container) return;
    container.innerHTML = '';

    const top3 = (standings || []).slice(0, 3);
    if (top3.length === 0) {
      container.hidden = true;
      return;
    }

    container.hidden = false;
    top3.forEach((entry, idx) => {
      const rank = idx + 1;
      const slot = document.createElement('div');
      slot.className = `podium-slot podium-slot--${rank}`;

      const medal = document.createElement('span');
      medal.className = 'podium-medal';
      medal.textContent = rank === 1 ? '🏆 1º' : rank === 2 ? '🥈 2º' : '🥉 3º';

      const driver = document.createElement('span');
      driver.className = 'podium-driver';
      driver.textContent = entry.isPlayer ? `${entry.name} (VOCÊ)` : entry.name;

      const pts = document.createElement('span');
      pts.className = 'podium-pts';
      pts.textContent = `${entry.points} PTS`;

      slot.append(medal, driver, pts);
      container.appendChild(slot);
    });
  }

  _updateBrandSubtitle() {
    if (!this.el.brandSubtitle) return;
    const trackPart = this._currentTrackName || 'SUNSET SPRINT';
    const carPart = this._currentCarLabel || 'FIAT UNO MEAN MACHINE';
    const prefix = this._championshipRoundInfo
      ? `ETAPA ${this._championshipRoundInfo.round}/${this._championshipRoundInfo.totalRounds} • `
      : '';
    this.el.brandSubtitle.textContent = `${prefix}${trackPart} // ${carPart}`;
  }

  setFaceBundle(faceBundle) {
    this.portrait.setFaceBundle(faceBundle);
  }

  setFaceState(state, durationMs = 2000, options = {}) {
    this.portrait.setFaceState(state, durationMs, options);
  }

  /**
   * Conecta os eventos reais da corrida (ultrapassagem, ser ultrapassado, colisão,
   * vitória e derrota) às expressões do retrato e pulsos visuais da HUD.
   *
   * @param {Array<{ type: string, position?: number, reason?: string, target?: string }>} events
   */
  handleRaceEvents(events) {
    if (!events || events.length === 0) return;

    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      switch (ev.type) {
        case 'WIN':
          this.portrait.setFaceState(FACE_STATES.WIN, 0);
          this.portrait.pulseFrame('win');
          break;
        case 'LOSE':
          this.portrait.setFaceState(FACE_STATES.LOSE, 0);
          this.portrait.pulseFrame('danger');
          break;
        case 'OVERTAKE':
          this.portrait.setFaceState(FACE_STATES.LAUGH, 2000);
          this.portrait.pulseFrame('overtake');
          this._pulsePos('up');
          break;
        case 'OVERTAKEN':
          this.portrait.setFaceState(FACE_STATES.ANGRY, 2000);
          this.portrait.pulseFrame('danger');
          this._pulsePos('down');
          break;
        case 'COLLISION':
          this.portrait.pulseFrame('danger');
          if (ev.target === 'rival') {
            this.portrait.setFaceState(FACE_STATES.ANGRY, 1400);
          }
          break;
        case 'FUEL_PICKUP':
          this._flashFuelPickup();
          this.portrait.pulseFrame('overtake');
          break;
        case 'FUEL_LOW':
          this.portrait.setFaceState(FACE_STATES.ANGRY, 1500);
          this.portrait.pulseFrame('danger');
          break;
        case 'FUEL_EMPTY':
          this.portrait.setFaceState(FACE_STATES.ANGRY, 2600, { force: true });
          this.portrait.pulseFrame('danger');
          break;
        case 'NITRO_START':
          this.portrait.setFaceState(FACE_STATES.LAUGH, 1400);
          this.portrait.pulseFrame('overtake');
          break;
        case 'NITRO_RECHARGE':
          if (this.el.nitroRow) {
            this.el.nitroRow.classList.remove('is-recharged');
            void this.el.nitroRow.offsetWidth;
            this.el.nitroRow.classList.add('is-recharged');
          }
          break;
        default:
          break;
      }
    }
  }

  _pulsePos(direction) {
    if (!this.el.pos) return;
    this.el.pos.classList.remove('is-pos-up', 'is-pos-down');
    void this.el.pos.offsetWidth;
    this.el.pos.classList.add(direction === 'up' ? 'is-pos-up' : 'is-pos-down');
  }

  _flashFuelPickup() {
    if (this.el.fuelRow) {
      this.el.fuelRow.classList.remove('is-refuel-flash');
      void this.el.fuelRow.offsetWidth;
      this.el.fuelRow.classList.add('is-refuel-flash');
    }
    if (this.el.fuelPop) {
      this.el.fuelPop.classList.remove('is-visible');
      void this.el.fuelPop.offsetWidth;
      this.el.fuelPop.classList.add('is-visible');
    }
  }

  resetPortrait() {
    this.portrait.reset();
  }

  /**
   * Limpa alertas, flashes e estados visuais de combustível/nitro ao reiniciar
   * corrida ('COUNTDOWN'), trocar pista ou avançar etapa no Campeonato.
   */
  resetTelemetry() {
    delete this._cache.fuelLit;
    delete this._cache.fuelTier;
    delete this._cache.showFuelAlert;
    delete this._cache.showLowFuelTag;
    delete this._cache.nitroRounded;
    delete this._cache.nitroActive;
    delete this._cache.nitroLocked;

    if (this.el.fuelRow) {
      this.el.fuelRow.classList.remove('tier-mid', 'tier-low', 'tier-empty', 'is-refuel-flash');
      this.el.fuelRow.classList.add('tier-high');
    }
    if (this.el.lowFuelTag) this.el.lowFuelTag.hidden = true;
    if (this.el.fuelAlert) this.el.fuelAlert.hidden = true;
    if (this.el.timeOver) this.el.timeOver.hidden = true;
    delete this._cache.endStateKey;
    if (this.el.fuelPop) this.el.fuelPop.classList.remove('is-visible');
    if (this.el.nitroRow) this.el.nitroRow.classList.remove('is-active', 'is-locked', 'is-recharged');
    if (this.el.portraitPanel) this.el.portraitPanel.classList.remove('is-nitro-glow');

    for (let i = 0; i < this._fuelSegElements.length; i++) {
      this._fuelSegElements[i].classList.add('is-lit');
    }
    for (let i = 0; i < this.el.nitroSegs.length; i++) {
      if (this.el.nitroSegs[i]) this.el.nitroSegs[i].style.width = '100%';
    }
    this._setText('fuelPct', '100%');
    this._setText('nitroPct', '3 / 3');
  }

  /**
   * Controla o semáforo arcade de largada ('3' | '2' | '1' | 'GO').
   */
  setCountdown(step) {
    const el = this.el.trafficLight;
    if (!el) return;

    el.hidden = false;
    el.dataset.step = String(step);
    el.classList.remove('is-step-pop', 'is-go-fade');
    void el.offsetWidth;

    const bulbs = [this.el.tlBulb1, this.el.tlBulb2, this.el.tlBulb3];
    bulbs.forEach((b) => b && b.classList.remove('is-red', 'is-gold', 'is-green'));

    if (step === '3' || step === 3) {
      if (bulbs[0]) bulbs[0].classList.add('is-red');
      if (this.el.tlLabel) this.el.tlLabel.textContent = '3';
      el.classList.add('is-step-pop');
    } else if (step === '2' || step === 2) {
      if (bulbs[0]) bulbs[0].classList.add('is-red');
      if (bulbs[1]) bulbs[1].classList.add('is-red');
      if (this.el.tlLabel) this.el.tlLabel.textContent = '2';
      el.classList.add('is-step-pop');
    } else if (step === '1' || step === 1) {
      if (bulbs[0]) bulbs[0].classList.add('is-red');
      if (bulbs[1]) bulbs[1].classList.add('is-red');
      if (bulbs[2]) bulbs[2].classList.add('is-gold');
      if (this.el.tlLabel) this.el.tlLabel.textContent = '1';
      el.classList.add('is-step-pop');
    } else if (step === 'GO') {
      bulbs.forEach((b) => b && b.classList.add('is-green'));
      if (this.el.tlLabel) this.el.tlLabel.textContent = 'VAI!';
      el.classList.add('is-go-fade');
    }
  }

  hideCountdown() {
    const el = this.el.trafficLight;
    if (!el) return;
    el.hidden = true;
    el.classList.remove('is-step-pop', 'is-go-fade');
    [this.el.tlBulb1, this.el.tlBulb2, this.el.tlBulb3].forEach(
      (b) => b && b.classList.remove('is-red', 'is-gold', 'is-green'),
    );
  }

  setMutedState(isMuted) {
    if (!this.el.muteBtn) return;
    this.el.muteBtn.classList.toggle('is-muted', isMuted);
    this.el.muteBtn.setAttribute('aria-pressed', String(isMuted));
    if (this.el.muteIcon) this.el.muteIcon.textContent = isMuted ? '🔇' : '🔊';
    if (this.el.muteLabel) this.el.muteLabel.textContent = isMuted ? 'MUTED' : 'SFX ON';
  }

  update(player, fps, track = null) {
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

    // Barra de Combustível segmentada (10 células):
    // 100%-50% Electric Cyan | 50%-25% Sunset Gold | <25% Arcade Red piscando + "LOW FUEL"
    const fuelPctInt = Math.ceil(player.fuelPercent * 100);
    this._setText('fuelPct', `${fuelPctInt}%`);
    const fuelLit = Math.ceil(player.fuelPercent * FUEL_SEGMENTS);
    if (this._cache.fuelLit !== fuelLit) {
      this._cache.fuelLit = fuelLit;
      for (let i = 0; i < this._fuelSegElements.length; i++) {
        this._fuelSegElements[i].classList.toggle('is-lit', i < fuelLit);
      }
    }

    const fuelTier = player.isOutOfFuel
      ? 'empty'
      : player.fuel < 25
        ? 'low'
        : player.fuel < 50
          ? 'mid'
          : 'high';
    if (this._cache.fuelTier !== fuelTier && this.el.fuelRow) {
      this._cache.fuelTier = fuelTier;
      this.el.fuelRow.classList.toggle('tier-high', fuelTier === 'high');
      this.el.fuelRow.classList.toggle('tier-mid', fuelTier === 'mid');
      this.el.fuelRow.classList.toggle('tier-low', fuelTier === 'low');
      this.el.fuelRow.classList.toggle('tier-empty', fuelTier === 'empty');
    }

    const showLowFuelTag = player.raceStarted && player.isLowFuel;
    if (this._cache.showLowFuelTag !== showLowFuelTag && this.el.lowFuelTag) {
      this._cache.showLowFuelTag = showLowFuelTag;
      this.el.lowFuelTag.hidden = !showLowFuelTag;
    }

    if (this._cache.showFuelAlert !== player.isOutOfFuel && this.el.fuelAlert) {
      this._cache.showFuelAlert = player.isOutOfFuel;
      this.el.fuelAlert.hidden = !player.isOutOfFuel;
    }

    if (this.el.fuelPop && player.fuelPickupFlashTimer <= 0 && this.el.fuelPop.classList.contains('is-visible')) {
      this.el.fuelPop.classList.remove('is-visible');
    }

    // Barra de Nitro dividida em 3 segmentos (0 a 100%)
    const nitroPct = player.nitroPercent * 100;
    const nitroRounded = Math.round(nitroPct);
    if (this._cache.nitroRounded !== nitroRounded) {
      this._cache.nitroRounded = nitroRounded;
      const segSize = 100 / 3;
      const fullCharges = Math.ceil(nitroPct / segSize);
      this._setText('nitroPct', `${Math.min(3, fullCharges)} / 3`);
      for (let i = 0; i < 3; i++) {
        const segEl = this.el.nitroSegs[i];
        if (!segEl) continue;
        const fill = Math.max(0, Math.min(100, ((nitroPct - i * segSize) / segSize) * 100));
        segEl.style.width = `${fill}%`;
      }
    }

    const nitroLocked = player.isOutOfFuel || player.nitro <= 0;
    if (this._cache.nitroActive !== player.nitroActive || this._cache.nitroLocked !== nitroLocked) {
      this._cache.nitroActive = player.nitroActive;
      this._cache.nitroLocked = nitroLocked;
      if (this.el.nitroRow) {
        this.el.nitroRow.classList.toggle('is-active', player.nitroActive);
        this.el.nitroRow.classList.toggle('is-locked', nitroLocked);
      }
      if (this.el.portraitPanel) {
        this.el.portraitPanel.classList.toggle('is-nitro-glow', player.nitroActive);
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

    // Overlay de Fim de Corrida ('FINISHED' — Vitória no pódio 1º-3º ou Derrota 4º+/Time Over)
    const endStateKey = player.raceResult || (player.isTimeOver ? 'LOSE' : '');
    if (this._cache.endStateKey !== endStateKey && this.el.timeOver) {
      this._cache.endStateKey = endStateKey;
      const isFinished = Boolean(endStateKey);
      this.el.timeOver.hidden = !isFinished;

      if (isFinished) {
        const isWin = endStateKey === 'WIN';
        this._setText('finalScore', String(player.score).padStart(6, '0'));
        this._setText('finalTime', this._formatRaceTime(player.totalRaceTime || 0));

        if (this.el.endCard) {
          this.el.endCard.classList.toggle('is-win', isWin);
        }
        if (this.el.endBadge) {
          this.el.endBadge.textContent = isWin
            ? player.racePosition === 1
              ? 'VITÓRIA ABSOLUTA!'
              : 'VITÓRIA NO PÓDIO!'
            : player.isTimeOver
              ? 'TEMPO ESGOTADO — DERROTA'
              : 'FORA DO PÓDIO — DERROTA';
        }
        if (this.el.endTitle) {
          this.el.endTitle.textContent = player.isTimeOver
            ? `TIME OVER! (${player.racePosition}º)`
            : `${player.racePosition}º LUGAR!`;
        }
        this._renderStandings(player.finalStandings);
      } else {
        if (this.el.endCard) {
          this.el.endCard.classList.remove('is-win', 'is-world-tour-end');
        }
        if (this.el.endSub) this.el.endSub.hidden = true;
        if (this.el.finalPodium) this.el.finalPodium.hidden = true;
        if (this.el.nextRoundBtn) this.el.nextRoundBtn.hidden = true;
        if (this.el.restartBtn) {
          this.el.restartBtn.hidden = false;
          this.el.restartBtn.textContent = 'CORRER NOVAMENTE (R)';
        }
        if (this.el.switchPilotBtn) {
          this.el.switchPilotBtn.textContent = 'MENU PRINCIPAL / TROCAR PILOTO';
        }
        this.portrait.reset();
      }
    }

    // Atualiza o retrato animado do piloto (estilo Doomguy) e o Minimapa + Barra de Progresso
    this.portrait.update(player.speedPercent);
    if (track) {
      this.minimap.update(track, player);
    }

    // Badge de status no cabeçalho
    let statusText = 'READY';
    let statusClass = 'hud-badge';
    if (player.raceResult === 'WIN') {
      statusText = 'WINNER!';
      statusClass = 'hud-badge hud-badge--turbo';
    } else if (player.isTimeOver || player.raceResult === 'LOSE') {
      statusText = player.isTimeOver ? 'TIME OVER' : 'FINISH';
      statusClass = 'hud-badge hud-badge--danger';
    } else if (player.crashTimer > 0) {
      statusText = 'CRASH!';
      statusClass = 'hud-badge hud-badge--danger';
    } else if (player.isOutOfFuel && player.raceStarted) {
      statusText = 'TANQUE VAZIO!';
      statusClass = 'hud-badge hud-badge--danger';
    } else if (player.nitroActive) {
      statusText = 'NITRO!';
      statusClass = 'hud-badge hud-badge--turbo';
    } else if (player.isLowFuel && player.raceStarted) {
      statusText = 'LOW FUEL';
      statusClass = 'hud-badge hud-badge--warn';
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

  _buildFuelSegments() {
    if (!this.el.fuelBars) return [];
    this.el.fuelBars.innerHTML = '';
    const segs = [];
    for (let i = 0; i < FUEL_SEGMENTS; i++) {
      const seg = document.createElement('span');
      seg.className = 'fuel-seg is-lit';
      this.el.fuelBars.appendChild(seg);
      segs.push(seg);
    }
    return segs;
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

  _renderStandings(standings, { showPoints = false } = {}) {
    const list = this.el.standingsList;
    if (!list) return;
    list.innerHTML = '';

    if (!standings || standings.length === 0) return;

    // Organiza 1..5 na coluna esquerda e 6..10 na coluna direita para leitura rápida
    const half = Math.ceil(standings.length / 2);
    const ordered = [];
    for (let i = 0; i < half; i++) {
      if (standings[i]) ordered.push(standings[i]);
      if (standings[i + half]) ordered.push(standings[i + half]);
    }

    for (const entry of ordered) {
      const li = document.createElement('li');
      const classes = ['standing-row'];
      if (entry.position <= 3) classes.push('is-podium');
      if (entry.isPlayer) classes.push('is-player');
      li.className = classes.join(' ');

      const posSpan = document.createElement('span');
      posSpan.className = 'standing-pos';
      posSpan.textContent = `${entry.position}º`;

      const nameSpan = document.createElement('span');
      nameSpan.className = 'standing-name';
      nameSpan.textContent = entry.isPlayer ? `${entry.name.toUpperCase()} (VOCÊ)` : entry.name;

      const pctSpan = document.createElement('span');
      pctSpan.className = 'standing-pct';
      pctSpan.textContent = showPoints
        ? `${entry.points ?? 0} PTS`
        : `${Math.round((entry.progress || 0) * 100)}%`;

      li.appendChild(posSpan);
      li.appendChild(nameSpan);
      li.appendChild(pctSpan);
      list.appendChild(li);
    }
  }

  _formatRaceTime(seconds) {
    const clamped = Math.max(0, seconds);
    const mins = Math.floor(clamped / 60);
    const secs = Math.floor(clamped % 60);
    const centis = Math.floor((clamped - Math.floor(clamped)) * 100);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
  }

  _setText(key, value) {
    if (this._cache[key] !== value && this.el[key]) {
      this._cache[key] = value;
      this.el[key].textContent = value;
    }
  }
}
