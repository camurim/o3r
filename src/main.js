import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  DEFAULT_CHARACTER_ID,
  getAvailableCharacters,
  getCharacterById,
} from './config/characters.js';
import { GAME_CONFIG, IS_DEBUG_BUILD } from './config/constants.js';
import {
  getGridSlotForPlayer,
  MULTIPLAYER_ENABLED,
  SPLIT_SCREEN_ORIENTATION,
} from './config/multiplayer.js';
import { PLAYER_REACTION_ID, REACTION_ANIMATIONS } from './config/reactions.js';
import { ALL_TRACK_SPRITES, FACE_STATES } from './config/sprites.js';
import { DEFAULT_TRACK_ID } from './config/tracks.js';
import { AssetLoader } from './engine/AssetLoader.js';
import { GameLoop } from './engine/GameLoop.js';
import { GamepadManager } from './engine/GamepadManager.js';
import { InputManager } from './engine/InputManager.js';
import { LanSession } from './engine/LanSession.js';
import { percentRemaining } from './engine/math.js';
import { registerLanDeepLinkListener } from './engine/QrManager.js';
import { SoundManager } from './engine/SoundManager.js';
import { renderSplitScreen } from './engine/splitScreenRenderer.js';
import { detectTouchDevice, TouchController } from './engine/TouchController.js';
import { TrackStorage } from './engine/TrackStorage.js';
import { ParallaxBackground } from './render/ParallaxBackground.js';
import { ReactionManager } from './render/reactionManager.js';
import { RoadRenderer } from './render/RoadRenderer.js';
import { CharacterSelectController } from './ui/CharacterSelectController.js';
import { HudController } from './ui/HudController.js';
import { LanLobbyController } from './ui/LanLobbyController.js';
import { TrackEditorController } from './ui/TrackEditorController.js';
import {
  CHAMPIONSHIP_QUALIFY_MAX_POS,
  ChampionshipManager,
  GAME_MODES,
} from './world/ChampionshipManager.js';
import { createPlayerState, updatePlayer } from './world/Player.js';
import { TrackBuilder } from './world/TrackBuilder.js';
import { TrafficManager } from './world/TrafficManager.js';

const championship = new ChampionshipManager();

// Estado global do jogo ('SELECT' | 'EDITOR' | 'COUNTDOWN' | 'RACING' | 'FINISHED')
const gameState = {
  screen: 'SELECT',
  gameMode: GAME_MODES.SINGLE_RACE,
  playerCount: 1, // 1 = Solo | 2 = 2 Jogadores Locais (Split-Screen)
  splitScreenOrientation: SPLIT_SCREEN_ORIENTATION,
  multiplayerEnabled: MULTIPLAYER_ENABLED,
  isPaused: false,
  selectedCharacterId: DEFAULT_CHARACTER_ID,
  selectedCharacterIds: [DEFAULT_CHARACTER_ID, 'mumu_roncador'],
  selectedTrackId: DEFAULT_TRACK_ID,
  editorTestTrack: null,
  championshipState: championship.state,
};

const COUNTDOWN_GO_FADE_SECONDS = 0.85;
const MULTIPLAYER_FINISH_GRACE_SECONDS = 10.0;

// Atalhos temporários de debug (teclas 1 a 6) para testar todas as expressões da HUD
const FACE_DEBUG_SLOTS = Object.freeze([
  FACE_STATES.SELECT,
  FACE_STATES.NEUTRAL,
  FACE_STATES.ANGRY,
  FACE_STATES.LAUGH,
  FACE_STATES.WIN,
  FACE_STATES.LOSE,
]);

async function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) {
    throw new Error('Elemento #game-canvas não encontrado.');
  }

  canvas.width = GAME_CONFIG.CANVAS_WIDTH;
  canvas.height = GAME_CONFIG.CANVAS_HEIGHT;

  const ctx = canvas.getContext('2d');

  // Heartbeat leve para o launcher desktop Go (evita encerramento prematuro quando
  // o Edge no Windows delega a janela para um processo em segundo plano na 1ª execução)
  const isLocalDesktopHost =
    window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost';
  let heartbeatTimerId = null;
  const sendDesktopBye = () => {
    if (!isLocalDesktopHost) return;
    try {
      navigator.sendBeacon?.('./__o3r_bye');
    } catch {
      // Ignora em ambientes sem suporte a sendBeacon
    }
  };
  if (isLocalDesktopHost) {
    const sendDesktopPing = () => {
      void fetch('./__o3r_ping', { method: 'GET', cache: 'no-store' }).catch(() => {});
    };
    sendDesktopPing();
    heartbeatTimerId = window.setInterval(sendDesktopPing, 2000);
    window.addEventListener('pagehide', sendDesktopBye);
  }

  // Remove dicas de atalhos exclusivos de debug na versão release
  if (!IS_DEBUG_BUILD) {
    document.querySelectorAll('[data-debug-only]').forEach((el) => el.remove());
  }

  const fullscreenBtn = document.getElementById('fullscreen-btn');

  const syncFullscreenButton = () => {
    const isFs = Boolean(document.fullscreenElement);
    document.body.classList.toggle('is-fullscreen', isFs);
    if (isFs) {
      // Impede que um toque rápido em ESC saia do fullscreen em Chromium/Edge
      // (o navegador exige segurar ESC por ~1-2s para sair, liberando ESC para Pausa)
      if (navigator.keyboard && typeof navigator.keyboard.lock === 'function') {
        void navigator.keyboard.lock(['Escape']).catch(() => {});
      }
    } else if (navigator.keyboard && typeof navigator.keyboard.unlock === 'function') {
      try {
        navigator.keyboard.unlock();
      } catch {
        // Ignora caso não haja lock ativo
      }
    }
    if (fullscreenBtn instanceof HTMLButtonElement) {
      fullscreenBtn.textContent = isFs ? '✕ Sair Tela Cheia' : '⛶ Tela Cheia';
      fullscreenBtn.setAttribute('aria-pressed', String(isFs));
      fullscreenBtn.classList.toggle('is-active', isFs);
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  const onFullscreenKeyDown = (event) => {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.code !== 'KeyF') return;
    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    event.preventDefault();
    toggleFullscreen();
  };

  window.addEventListener('keydown', onFullscreenKeyDown);

  if (fullscreenBtn instanceof HTMLButtonElement) {
    fullscreenBtn.addEventListener('click', () => {
      toggleFullscreen();
      fullscreenBtn.blur();
    });
    document.addEventListener('fullscreenchange', syncFullscreenButton);
    syncFullscreenButton();
  }

  const isNativeAndroid = Capacitor.isNativePlatform();
  const isTouchCapable = detectTouchDevice() || isNativeAndroid;
  document.body.classList.toggle('is-native-android', isNativeAndroid);
  document.body.classList.toggle('is-touch-device', isTouchCapable);

  const touchToggleBtn = document.getElementById('touch-toggle-btn');
  const portraitWarningEl = document.getElementById('portrait-warning');

  const syncPortraitWarning = () => {
    if (!portraitWarningEl) return;
    const isPortrait = window.innerHeight > window.innerWidth;
    const shouldWarn = isTouchCapable && isPortrait && Math.min(window.innerWidth, window.innerHeight) <= 900;
    portraitWarningEl.hidden = !shouldWarn;
  };
  window.addEventListener('resize', syncPortraitWarning);
  window.addEventListener('orientationchange', syncPortraitWarning);
  syncPortraitWarning();

  const gamepadStatusEl = document.getElementById('gamepad-status');
  const gamepads = new GamepadManager({
    onStatusChange: (count) => {
      if (!gamepadStatusEl) return;
      if (count <= 0) {
        gamepadStatusEl.hidden = true;
        gamepadStatusEl.textContent = '';
      } else if (count === 1) {
        gamepadStatusEl.hidden = false;
        gamepadStatusEl.textContent = '🎮 P1';
      } else {
        gamepadStatusEl.hidden = false;
        gamepadStatusEl.textContent = '🎮 P1+P2';
      }
    },
  });
  gamepads.attach();

  const sound = new SoundManager();
  const touch = new TouchController({
    onFirstInteraction: () => {
      // Desbloqueia Web Audio no primeiro toque em dispositivos móveis
      if (sound.ctx && sound.ctx.state === 'suspended') {
        void sound.ctx.resume().catch(() => {});
      }
    },
    onModeChange: (mode) => {
      if (touchToggleBtn instanceof HTMLButtonElement) {
        touchToggleBtn.textContent = `Touch: ${mode.toUpperCase()}`;
        touchToggleBtn.classList.toggle('is-active', mode === 'on');
      }
    },
  });
  touch.attach();

  if (touchToggleBtn instanceof HTMLButtonElement) {
    touchToggleBtn.textContent = `Touch: ${touch.overrideMode.toUpperCase()}`;
    touchToggleBtn.addEventListener('click', () => {
      touch.cycleOverrideMode();
      touchToggleBtn.blur();
    });
  }

  const syncTouchOverlayState = () => {
    const canDrive =
      (gameState.screen === 'COUNTDOWN' || gameState.screen === 'RACING') && !gameState.isPaused;
    touch.setActive(canDrive);
  };

  const input = new InputManager(gameState.playerCount, gamepads, touch);
  const lanSession = new LanSession();
  const lanState = {
    role: null, // null | 'host' | 'client'
    remoteInput: {
      left: false,
      right: false,
      accelerate: false,
      brake: false,
      nitro: false,
      tauntTriggered: false,
    },
    stateSyncAcc: 0,
    inputSyncAcc: 0,
    lastSentInputKey: '',
    lastLanConfig: null,
  };
  const resetLanRemoteInput = () => {
    lanState.remoteInput.left = false;
    lanState.remoteInput.right = false;
    lanState.remoteInput.accelerate = false;
    lanState.remoteInput.brake = false;
    lanState.remoteInput.nitro = false;
    lanState.remoteInput.tauntTriggered = false;
  };
  const trackBuilder = new TrackBuilder();
  const initialTrackConfig = TrackStorage.getById(gameState.selectedTrackId);
  let track = trackBuilder.buildTrack(initialTrackConfig, {
    playerCharacterId: gameState.selectedCharacterId,
  });
  const traffic = new TrafficManager();

  // Array modular de jogadores: [p1] em 1P ou [p1, p2] em 2P
  function buildPlayersArray(targetTrack = track) {
    const count = gameState.multiplayerEnabled ? gameState.playerCount : 1;
    input.setPlayerCount(count);
    const list = [];
    for (let i = 0; i < count; i++) {
      const charId = gameState.selectedCharacterIds[i] || gameState.selectedCharacterId;
      const slot = getGridSlotForPlayer(i, count);
      list.push(createPlayerState(i, charId, slot.startZ, slot.startX, targetTrack));
    }
    return list;
  }

  let players = buildPlayersArray(track);
  const getPrimaryPlayer = () => players[0];
  const initialCharacter = getCharacterById(gameState.selectedCharacterId);
  const background = new ParallaxBackground(canvas.width, canvas.height, track.palette);
  const renderer = new RoadRenderer(canvas.width, canvas.height);
  const reactions = new ReactionManager();

  // Helper de teste rápido no console: window.testReaction('LOW_FUEL', { duration: 3, animation: 'shake' })
  window.testReaction = (reactionId = 'LOW_FUEL', options = {}) => {
    const targetId = options.entityId || PLAYER_REACTION_ID;
    const duration = options.duration ?? 3.0;
    const ok = reactions.triggerReaction(targetId, reactionId, { ...options, duration });
    if (!ok) {
      console.warn(`[O3R] Reação "${reactionId}" não encontrada em REACTION_TYPES.`);
    }
    return ok;
  };
  const hud = new HudController({
    onToggleMute: () => sound.toggleMute(),
    onTogglePause: () => togglePause(),
    onResume: () => setPaused(false),
    onRestart: () => {
      restartRace();
      sound.playClick();
    },
    onSwitchPilot: () => {
      openCharacterSelect();
    },
    onBackToEditor: () => {
      openTrackEditor();
    },
    onNextRound: () => {
      startNextChampionshipRound();
    },
  });
  hud.setCharacter(initialCharacter);
  hud.setTrack(track);
  hud.setMutedState(sound.muted);

  const assets = new AssetLoader('./cars', './faces');

  let vehicleBundle = null;
  let sceneryBundle = null;

  const countdown = {
    elapsed: 0,
    lastStep: null,
    goFadeTimer: 0,
    mpFinishTimer: null, // Contagem regressiva de 10s em 2P após o 1º jogador cruzar a linha
  };

  /**
   * Reconstrói a pista e aplica a paleta visual (céu, sol, montanhas, cidade e neblina).
   */
  function selectTrack(trackId) {
    const trackConfig = TrackStorage.getById(trackId);
    gameState.selectedTrackId = trackConfig.id;
    track = trackBuilder.buildTrack(trackConfig, {
      playerCharacterId: gameState.selectedCharacterId,
    });
    background.setPalette(track.palette);
    hud.setTrack(track);
    players = buildPlayersArray(track);
    renderer.resetEffects();
    reactions.clearAll();
    hud.resetTelemetry();
  }

  /**
   * Atualiza globalmente o personagem ativo do jogador informado (padrão P1 = índice 0):
   * carro na pista, retrato na HUD, frases de provocação e subtítulo do veículo.
   */
  async function selectCharacter(
    characterId,
    { showSelectExpression = true, playerIndex = 0 } = {},
  ) {
    const character = getCharacterById(characterId);
    gameState.selectedCharacterIds[playerIndex] = character.id;
    if (playerIndex === 0) {
      gameState.selectedCharacterId = character.id;
    }

    const targetPlayer = players[playerIndex];
    if (targetPlayer) {
      targetPlayer.setCharacter(character);
    }
    if (playerIndex === 0) {
      hud.setCharacter(character);
    }

    const { vehicle, face } = await assets.loadCharacterAssets(character);
    // Garante consistência caso outro personagem tenha sido selecionado durante o load
    if (gameState.selectedCharacterIds[playerIndex] !== character.id) return;

    if (playerIndex === 0) {
      vehicleBundle = vehicle;
      hud.setFaceBundle(face);
      if (showSelectExpression && gameState.screen === 'RACING') {
        hud.setFaceState(FACE_STATES.SELECT, 1400, { force: true });
      }
    }
  }

  function setPaused(paused, { fromRemote = false, pausedBy = '' } = {}) {
    const canPause = gameState.screen === 'RACING' || gameState.screen === 'COUNTDOWN';
    const next = Boolean(paused) && canPause;
    if (gameState.isPaused === next) return;

    gameState.isPaused = next;
    const activeChar = getCharacterById(gameState.selectedCharacterId);
    const roundPrefix =
      gameState.gameMode === GAME_MODES.CHAMPIONSHIP && championship.state.active
        ? `ETAPA ${championship.state.currentRound + 1}/${championship.getTotalRounds()} • `
        : '';
    const ctxText = `${roundPrefix}${(track?.name || '').toUpperCase()} • ${activeChar.name.toUpperCase()}`;

    hud.setPaused(next, ctxText, { remotePausedBy: fromRemote && next ? pausedBy : '' });
    syncTouchOverlayState();
    input.clearJustPressed();
    sound.playClick();

    if (!fromRemote && lanState.role && lanSession.isOpen()) {
      lanSession.send({
        type: 'lan_pause',
        paused: next,
        pausedBy: lanState.role === 'host' ? 'P1 (HOST)' : 'P2 (CLIENT)',
      });
    }
  }

  function togglePause() {
    if (gameState.screen !== 'RACING' && gameState.screen !== 'COUNTDOWN') return;
    setPaused(!gameState.isPaused);
  }

  function resetTrackAndPlayer(trackOverride = null) {
    gameState.isPaused = false;
    hud.setPaused(false);
    const isChamp = gameState.gameMode === GAME_MODES.CHAMPIONSHIP && championship.state.active;
    const trackConfig =
      trackOverride ||
      gameState.editorTestTrack ||
      (isChamp ? championship.getCurrentTrackConfig() : TrackStorage.getById(gameState.selectedTrackId));

    track = trackBuilder.buildTrack(trackConfig, {
      playerCharacterId: gameState.selectedCharacterId,
      playerCharacterIds: gameState.selectedCharacterIds,
      playerCount: gameState.playerCount,
      fixedRoster: isChamp ? championship.state.roster : null,
      aiDifficulty: isChamp ? championship.getCurrentDifficulty() : null,
      qualifyMaxPosition: isChamp ? CHAMPIONSHIP_QUALIFY_MAX_POS : 3,
    });

    background.setPalette(track.palette);
    hud.setChampionshipRoundInfo(
      isChamp
        ? { round: championship.state.currentRound + 1, totalRounds: championship.getTotalRounds() }
        : null,
    );
    hud.setTrack(track);
    players = buildPlayersArray(track);
    renderer.resetEffects();
    reactions.clearAll();
    hud.resetPortrait();
    hud.resetTelemetry();
    input.clearJustPressed();
  }

  function startCountdown(trackOverride = null) {
    resetTrackAndPlayer(trackOverride);
    reactions.clearAll();
    countdown.elapsed = 0;
    countdown.lastStep = '3';
    countdown.goFadeTimer = 0;
    countdown.mpFinishTimer = null;
    gameState.screen = 'COUNTDOWN';
    syncTouchOverlayState();
    hud.setCountdown('3');
    sound.playCountdownBeep(false);
  }

  function restartRace() {
    if (lanState.role === 'host' && lanSession.isOpen() && lanState.lastLanConfig) {
      void startLanRaceAsHost(lanState.lastLanConfig);
      return;
    }
    if (lanState.role === 'client') {
      return;
    }
    // Se foi eliminado ou concluiu o campeonato, reiniciar começa um novo campeonato da etapa 1
    if (
      gameState.gameMode === GAME_MODES.CHAMPIONSHIP &&
      (championship.state.eliminated || championship.state.completed)
    ) {
      const activeChar = getCharacterById(gameState.selectedCharacterId);
      gameState.championshipState = championship.init(activeChar);
      gameState.selectedTrackId = championship.getCurrentTrackId();
    }
    startCountdown();
  }

  async function startRaceWithCharacter(
    characterId,
    trackId = gameState.selectedTrackId,
    mode = gameState.gameMode,
    playerCount = gameState.playerCount,
    selectedIds = gameState.selectedCharacterIds,
  ) {
    gameState.editorTestTrack = null;
    gameState.playerCount = playerCount === 2 ? 2 : 1;
    gameState.gameMode =
      gameState.playerCount === 2
        ? GAME_MODES.SINGLE_RACE
        : mode === GAME_MODES.CHAMPIONSHIP
          ? GAME_MODES.CHAMPIONSHIP
          : GAME_MODES.SINGLE_RACE;
    hud.setEditorTestMode(false);
    hud.setSplitScreenMode(gameState.playerCount === 2);

    const p1Id = Array.isArray(selectedIds) && selectedIds[0] ? selectedIds[0] : characterId;
    const p2Id =
      Array.isArray(selectedIds) && selectedIds[1]
        ? selectedIds[1]
        : gameState.selectedCharacterIds[1] || 'mumu_roncador';
    gameState.selectedCharacterIds = [p1Id, p2Id];

    const activeChar = getCharacterById(p1Id);
    await selectCharacter(activeChar.id, { showSelectExpression: false, playerIndex: 0 });
    if (gameState.playerCount === 2) {
      await selectCharacter(p2Id, { showSelectExpression: false, playerIndex: 1 });
    }

    if (gameState.gameMode === GAME_MODES.CHAMPIONSHIP) {
      gameState.championshipState = championship.init(activeChar);
      gameState.selectedTrackId = championship.getCurrentTrackId();
    } else {
      gameState.championshipState = championship.reset();
      gameState.selectedTrackId = TrackStorage.getById(trackId).id;
    }

    characterSelect.hide();
    trackEditor.hide();
    startCountdown();
  }

  function startNextChampionshipRound() {
    if (gameState.gameMode !== GAME_MODES.CHAMPIONSHIP || !championship.state.active) return;
    const nextTrackId = championship.advanceRound();
    if (!nextTrackId) {
      openCharacterSelect();
      return;
    }
    gameState.selectedTrackId = nextTrackId;
    startCountdown();
  }

  async function testTrackFromEditor(trackJson) {
    gameState.gameMode = GAME_MODES.SINGLE_RACE;
    gameState.championshipState = championship.reset();
    gameState.editorTestTrack = trackJson;
    hud.setEditorTestMode(true);
    await selectCharacter(gameState.selectedCharacterId, { showSelectExpression: false });
    characterSelect.hide();
    trackEditor.hide();
    startCountdown(trackJson);
  }

  function openTrackEditor() {
    gameState.isPaused = false;
    hud.setPaused(false);
    gameState.screen = 'EDITOR';
    syncTouchOverlayState();
    countdown.elapsed = 0;
    countdown.lastStep = null;
    countdown.goFadeTimer = 0;
    hud.hideCountdown();
    characterSelect.hide();
    trackEditor.show();
    sound.playClick();
  }

  function openCharacterSelect() {
    if (lanState.role) {
      lanSession.disconnect();
      lanState.role = null;
      resetLanRemoteInput();
    }
    lanLobby?.hide();
    gameState.screen = 'SELECT';
    syncTouchOverlayState();
    gameState.editorTestTrack = null;
    gameState.championshipState = championship.reset();
    hud.setChampionshipRoundInfo(null);
    hud.setEditorTestMode(false);
    hud.setSplitScreenMode(false);
    countdown.elapsed = 0;
    countdown.lastStep = null;
    countdown.goFadeTimer = 0;
    countdown.mpFinishTimer = null;
    hud.hideCountdown();
    trackEditor.hide();
    resetTrackAndPlayer();
    characterSelect.show(
      gameState.selectedCharacterId,
      gameState.selectedTrackId,
      gameState.gameMode,
      gameState.playerCount,
      gameState.selectedCharacterIds,
    );
    sound.playClick();
  }

  function cycleCharacter() {
    const available = getAvailableCharacters();
    if (available.length < 2) return;
    const currentIdx = available.findIndex((c) => c.id === gameState.selectedCharacterId);
    const next = available[(currentIdx + 1) % available.length];
    selectCharacter(next.id);
    sound.playClick();
  }

  const trackEditor = new TrackEditorController({
    onTestTrack: (trackJson) => {
      testTrackFromEditor(trackJson);
    },
    onClose: () => {
      openCharacterSelect();
    },
    onTracksChanged: (savedTrackId) => {
      characterSelect.refreshTracks();
      if (savedTrackId) {
        gameState.selectedTrackId = savedTrackId;
        characterSelect.setSelectedTrack(savedTrackId, { silent: true });
      }
    },
  });

  // =========================================================================
  // Multiplayer em Rede Local (LAN — Host / Client com QR Code)
  // =========================================================================

  function serializePlayerForLan(p) {
    return {
      z: p.position,
      x: p.x,
      speed: p.speed,
      steer: p.steer,
      tiltAngle: p.tiltAngle,
      turnState: p.turnState,
      isBraking: p.isBraking,
      isOffRoad: p.isOffRoad,
      crashTimer: p.crashTimer,
      skyOffset: p.skyOffset,
      mountainOffset: p.mountainOffset,
      cityOffset: p.cityOffset,
      gear: p.gear,
      gearRpm: p.gearRpm,
      revLevel: p.revLevel,
      fuel: p.fuel,
      nitro: p.nitro,
      nitroActive: p.nitroActive,
      lap: p.lap,
      totalDistance: p.totalDistance,
      racePosition: p.racePosition,
      score: p.score,
      timeRemaining: p.timeRemaining,
      totalRaceTime: p.totalRaceTime,
      raceStarted: p.raceStarted,
      isFinished: p.isFinished,
      isTimeOver: p.isTimeOver,
      finishRank: p.finishRank,
      tauntTimer: p.tauntTimer,
      tauntQuote: p.tauntQuote,
      characterId: p.characterId,
      faceState: p.faceState,
    };
  }

  function applyLanSnapshotToPlayer(p, snap) {
    if (!p || !snap) return;
    p.position = snap.z ?? p.position;
    p.x = snap.x ?? p.x;
    p.speed = snap.speed ?? p.speed;
    p.steer = snap.steer ?? p.steer;
    p.tiltAngle = snap.tiltAngle ?? p.tiltAngle;
    if (snap.turnState) p.turnState = snap.turnState;
    p.isBraking = Boolean(snap.isBraking);
    p.isOffRoad = Boolean(snap.isOffRoad);
    p.crashTimer = snap.crashTimer ?? 0;
    if (typeof snap.skyOffset === 'number') p.skyOffset = snap.skyOffset;
    if (typeof snap.mountainOffset === 'number') p.mountainOffset = snap.mountainOffset;
    if (typeof snap.cityOffset === 'number') p.cityOffset = snap.cityOffset;
    if (snap.gear !== undefined) p.gear = snap.gear;
    if (typeof snap.gearRpm === 'number') p.gearRpm = snap.gearRpm;
    if (typeof snap.revLevel === 'number') p.revLevel = snap.revLevel;
    p.fuel = snap.fuel ?? p.fuel;
    p.nitro = snap.nitro ?? p.nitro;
    p.nitroActive = Boolean(snap.nitroActive);
    p.lap = snap.lap ?? p.lap;
    p.totalDistance = snap.totalDistance ?? p.totalDistance;
    p.racePosition = snap.racePosition ?? p.racePosition;
    p.score = snap.score ?? p.score;
    p.timeRemaining = snap.timeRemaining ?? p.timeRemaining;
    p.totalRaceTime = snap.totalRaceTime ?? p.totalRaceTime;
    p.raceStarted = Boolean(snap.raceStarted);
    p.isFinished = Boolean(snap.isFinished);
    p.isTimeOver = Boolean(snap.isTimeOver);
    p.finishRank = snap.finishRank ?? p.finishRank;
    p.tauntTimer = snap.tauntTimer ?? 0;
    if (typeof snap.tauntQuote === 'string') p.tauntQuote = snap.tauntQuote;
    if (snap.faceState) p.faceState = snap.faceState;
  }

  function sendLanRaceStateSnapshot() {
    if (lanState.role !== 'host' || !lanSession.isOpen()) return;
    const rivals = (track.cars || []).map((car) => [
      Math.round(car.z),
      Number((car.offset || 0).toFixed(3)),
      Math.round(car.speed || 0),
    ]);
    lanSession.send({
      type: 'race_state',
      screen: gameState.screen,
      countdownStep: countdown.lastStep,
      mpFinishTimer: countdown.mpFinishTimer,
      players: players.map(serializePlayerForLan),
      rivals,
    });
  }

  async function startLanRaceAsHost(config) {
    lanState.lastLanConfig = { ...config };
    resetLanRemoteInput();
    lanState.stateSyncAcc = 0;

    const trackConfig = TrackStorage.getById(config.trackId);
    gameState.editorTestTrack = null;
    gameState.gameMode = GAME_MODES.SINGLE_RACE;
    gameState.playerCount = 2;
    gameState.selectedCharacterIds = [config.p1CharId, config.p2CharId];
    gameState.selectedCharacterId = config.p1CharId;
    gameState.selectedTrackId = trackConfig.id;

    hud.setEditorTestMode(false);
    hud.setSplitScreenMode(false);

    await selectCharacter(config.p1CharId, { showSelectExpression: false, playerIndex: 0 });
    await selectCharacter(config.p2CharId, { showSelectExpression: false, playerIndex: 1 });

    lanLobby.hide();
    characterSelect.hide();
    trackEditor.hide();
    startCountdown(trackConfig);
    // No modo LAN, cada tela controla apenas seu próprio jogador (P1 local no Host)
    input.setPlayerCount(1);

    lanSession.send({
      type: 'race_start',
      trackId: trackConfig.id,
      trackJson: trackConfig.isCustom ? trackConfig : null,
      p1CharId: config.p1CharId,
      p2CharId: config.p2CharId,
    });
    sendLanRaceStateSnapshot();
  }

  async function startLanRaceAsClient(msg) {
    resetLanRemoteInput();
    lanState.inputSyncAcc = 0;
    lanState.lastSentInputKey = '';

    const trackConfig = msg.trackJson || TrackStorage.getById(msg.trackId);
    gameState.editorTestTrack = null;
    gameState.gameMode = GAME_MODES.SINGLE_RACE;
    gameState.playerCount = 2;
    gameState.selectedCharacterIds = [msg.p1CharId, msg.p2CharId];
    gameState.selectedCharacterId = msg.p2CharId;
    gameState.selectedTrackId = trackConfig.id;

    hud.setEditorTestMode(false);
    hud.setSplitScreenMode(false);

    const p1Char = getCharacterById(msg.p1CharId);
    const p2Char = getCharacterById(msg.p2CharId);
    await assets.loadCharacterAssets(p1Char);
    const { vehicle: p2Vehicle, face: p2Face } = await assets.loadCharacterAssets(p2Char);

    lanLobby.hide();
    characterSelect.hide();
    trackEditor.hide();
    resetTrackAndPlayer(trackConfig);
    input.setPlayerCount(1);

    vehicleBundle = p2Vehicle;
    hud.setCharacter(p2Char);
    hud.setFaceBundle(p2Face);

    countdown.elapsed = 0;
    countdown.lastStep = '3';
    countdown.goFadeTimer = 0;
    countdown.mpFinishTimer = null;
    gameState.screen = 'COUNTDOWN';
    syncTouchOverlayState();
    hud.setCountdown('3');
    sound.playCountdownBeep(false);
  }

  function disconnectLanAndReturnToLobby(reason = '') {
    lanSession.disconnect();
    lanState.role = null;
    resetLanRemoteInput();
    if (gameState.screen !== 'SELECT') {
      openCharacterSelect();
    }
    void lanLobby.show();
    if (reason) {
      lanLobby.setStatus(reason, 'warn');
    }
  }

  function connectLanHost() {
    lanState.role = 'host';
    resetLanRemoteInput();
    lanSession.connect('host', {
      onMessage: (msg) => {
        if (msg.type === 'room_created') {
          void lanLobby.showHostRoom(msg.hostUrl, {
            p1CharId: gameState.selectedCharacterId,
            p2CharId: gameState.selectedCharacterIds[1] || 'mumu_roncador',
            trackId: gameState.selectedTrackId,
            clientReady: false,
          });
        } else if (msg.type === 'peer_joined') {
          lanLobby.setPeerConnected(true);
          lanSession.send({ type: 'room_sync', ...lanLobby.getRoomConfig() });
        } else if (msg.type === 'peer_left') {
          lanLobby.setPeerConnected(false);
          resetLanRemoteInput();
          if (gameState.screen === 'COUNTDOWN' || gameState.screen === 'RACING') {
            disconnectLanAndReturnToLobby('Jogador 2 desconectou durante a corrida.');
          }
        } else if (msg.type === 'client_select') {
          lanLobby.applyRoomSync({ p2CharId: msg.p2CharId, clientReady: Boolean(msg.ready) });
          lanSession.send({ type: 'room_sync', ...lanLobby.getRoomConfig() });
        } else if (msg.type === 'client_input') {
          lanState.remoteInput.left = Boolean(msg.left);
          lanState.remoteInput.right = Boolean(msg.right);
          lanState.remoteInput.accelerate = Boolean(msg.accelerate);
          lanState.remoteInput.brake = Boolean(msg.brake);
          lanState.remoteInput.nitro = Boolean(msg.nitro);
          if (msg.tauntTriggered) {
            lanState.remoteInput.tauntTriggered = true;
          }
        } else if (msg.type === 'lan_pause') {
          setPaused(Boolean(msg.paused), {
            fromRemote: true,
            pausedBy: msg.pausedBy || 'P2 (CLIENT)',
          });
        } else if (msg.type === 'error') {
          lanLobby.showChooseView(msg.message || 'Erro ao criar sala LAN.', 'error');
          lanState.role = null;
        }
      },
      onClose: (reason) => {
        if (lanState.role === 'host') {
          lanState.role = null;
          lanLobby.showChooseView(reason, 'warn');
        }
      },
    });
  }

  function connectLanClient(address) {
    lanState.role = 'client';
    resetLanRemoteInput();
    lanSession.connect(
      'client',
      {
        onMessage: (msg) => {
          if (msg.type === 'peer_joined') {
            lanLobby.showClientRoom(address);
          } else if (msg.type === 'room_sync') {
            lanLobby.applyRoomSync(msg);
          } else if (msg.type === 'race_start') {
            void startLanRaceAsClient(msg);
          } else if (msg.type === 'race_state') {
            if (Array.isArray(msg.players) && players.length >= 2) {
              applyLanSnapshotToPlayer(players[0], msg.players[0]);
              applyLanSnapshotToPlayer(players[1], msg.players[1]);
            }
            if (Array.isArray(msg.rivals) && Array.isArray(track.cars)) {
              const count = Math.min(msg.rivals.length, track.cars.length);
              for (let i = 0; i < count; i++) {
                const car = track.cars[i];
                const oldSegment = track.findSegment(car.z);
                car.z = msg.rivals[i][0];
                car.offset = msg.rivals[i][1];
                car.speed = msg.rivals[i][2];
                car.percent = percentRemaining(car.z, track.segmentLength);
                const newSegment = track.findSegment(car.z);
                if (oldSegment !== newSegment) {
                  const idx = oldSegment.cars.indexOf(car);
                  if (idx >= 0) oldSegment.cars.splice(idx, 1);
                  newSegment.cars.push(car);
                }
              }
            }
            countdown.mpFinishTimer = msg.mpFinishTimer ?? null;
            if (msg.countdownStep && msg.countdownStep !== countdown.lastStep) {
              countdown.lastStep = msg.countdownStep;
              hud.setCountdown(msg.countdownStep);
              sound.playCountdownBeep(msg.countdownStep === 'GO');
              if (msg.countdownStep === 'GO') {
                countdown.goFadeTimer = COUNTDOWN_GO_FADE_SECONDS;
              }
            }
            if (msg.screen === 'RACING' && gameState.screen === 'COUNTDOWN') {
              gameState.screen = 'RACING';
              syncTouchOverlayState();
            }
          } else if (msg.type === 'race_finish') {
            if (Array.isArray(msg.players) && players.length >= 2) {
              applyLanSnapshotToPlayer(players[0], msg.players[0]);
              applyLanSnapshotToPlayer(players[1], msg.players[1]);
            }
            countdown.mpFinishTimer = null;
            reactions.clearAll();
            gameState.screen = 'FINISHED';
            syncTouchOverlayState();
            hud.lockModalInteraction(260);
            hud.hideCountdown();
            hud.applyMultiplayerSummary(players, msg.standings || []);
          } else if (msg.type === 'lan_pause') {
            setPaused(Boolean(msg.paused), {
              fromRemote: true,
              pausedBy: msg.pausedBy || 'P1 (HOST)',
            });
          } else if (msg.type === 'peer_left') {
            disconnectLanAndReturnToLobby('O Host encerrou a sala LAN.');
          } else if (msg.type === 'error') {
            lanState.role = null;
            lanLobby.showChooseView(msg.message || 'Erro ao conectar na sala LAN.', 'error');
          }
        },
        onClose: (reason) => {
          if (lanState.role === 'client') {
            disconnectLanAndReturnToLobby(reason);
          }
        },
      },
      address,
    );
  }

  const lanLobby = new LanLobbyController({
    onHostRoom: () => {
      connectLanHost();
    },
    onJoinRoom: (address) => {
      connectLanClient(address);
    },
    onLeaveRoom: () => {
      lanSession.disconnect();
      lanState.role = null;
      resetLanRemoteInput();
    },
    onHostConfigChange: (cfg) => {
      if (lanState.role === 'host') {
        lanSession.send({ type: 'room_sync', ...cfg });
      }
    },
    onClientSelectChange: ({ p2CharId, ready }) => {
      if (lanState.role === 'client') {
        lanSession.send({ type: 'client_select', p2CharId, ready });
      }
    },
    onStartLanRace: (cfg) => {
      void startLanRaceAsHost(cfg);
    },
    onClose: () => {
      if (lanState.role) {
        lanSession.disconnect();
        lanState.role = null;
        resetLanRemoteInput();
      }
    },
  });

  // Deep link (o3r://join?ip=...) ou query string (?join=...) entra automaticamente na sala LAN
  registerLanDeepLinkListener((address) => {
    void lanLobby.show({ prefillAddress: address }).then(() => {
      connectLanClient(address);
    });
  });

  const characterSelect = new CharacterSelectController({
    onModeChange: (mode, playerCount) => {
      gameState.gameMode = mode;
      if (playerCount) {
        gameState.playerCount = playerCount;
      }
      if (mode === GAME_MODES.CHAMPIONSHIP && gameState.playerCount === 1) {
        selectTrack(championship.state.trackOrder[0]);
      } else {
        selectTrack(gameState.selectedTrackId);
      }
      sound.playClick();
    },
    onSelectChange: (characterId, playerIndex = 0) => {
      selectCharacter(characterId, { showSelectExpression: false, playerIndex });
      sound.playClick();
    },
    onTrackChange: (trackId) => {
      selectTrack(trackId);
      sound.playClick();
    },
    onConfirm: (characterId, trackId, mode, playerCount, selectedIds) => {
      startRaceWithCharacter(characterId, trackId, mode, playerCount, selectedIds);
    },
    onOpenEditor: () => {
      openTrackEditor();
    },
    onOpenLan: () => {
      sound.playClick();
      void lanLobby.show();
    },
  });
  characterSelect.attach();
  characterSelect.show(gameState.selectedCharacterId, gameState.selectedTrackId, gameState.gameMode);
  syncTouchOverlayState();

  // Botão físico/gesto Voltar do Android: pausa durante corrida e navega de volta nos menus
  const handleAndroidBackButton = () => {
    if (lanLobby.isOpen) {
      lanLobby.hide();
      if (lanState.role) {
        lanSession.disconnect();
        lanState.role = null;
        resetLanRemoteInput();
      }
      return;
    }
    if (gameState.screen === 'COUNTDOWN' || gameState.screen === 'RACING') {
      togglePause();
      return;
    }
    if (gameState.screen === 'EDITOR') {
      openCharacterSelect();
      return;
    }
    if (gameState.screen === 'FINISHED') {
      if (gameState.editorTestTrack) {
        openTrackEditor();
      } else {
        openCharacterSelect();
      }
      return;
    }
    if (gameState.screen === 'SELECT' && isNativeAndroid) {
      void CapacitorApp.exitApp();
    }
  };

  if (isNativeAndroid) {
    void CapacitorApp.addListener('backButton', () => {
      handleAndroidBackButton();
    }).catch(() => {});
  }

  // Expõe helpers globais para testes rápidos e futura integração com o Editor de Pistas
  window.O3R_STATE = gameState;
  window.TrackStorage = TrackStorage;
  window.selectCharacter = selectCharacter;
  window.selectTrack = selectTrack;
  window.openCharacterSelect = openCharacterSelect;
  window.openTrackEditor = openTrackEditor;
  window.setFaceState = (state, durationMs) =>
    hud.setFaceState(state, durationMs, { force: true });

  // Pré-carrega todos os personagens disponíveis e popula os cards da tela de seleção
  const availableChars = getAvailableCharacters();
  assets.preloadCharacters(availableChars).then((bundles) => {
    bundles.forEach(({ characterId, vehicle, face }) => {
      characterSelect.setCharacterAssets(characterId, { vehicle, face });
    });
  });
  selectCharacter(gameState.selectedCharacterId, { showSelectExpression: false });

  assets.loadSceneryCatalog(ALL_TRACK_SPRITES).then((bundle) => {
    sceneryBundle = bundle;
  });

  input.attach();

  const loop = new GameLoop({
    step: GAME_CONFIG.STEP,
    update: (dt) => {
      input.pollGamepads();
      const primaryPlayer = getPrimaryPlayer();

      if (gameState.screen === 'SELECT') {
        characterSelect.handleGamepadInput(gamepads.getSlot(0), gamepads.getSlot(1));
        traffic.update(dt, track, primaryPlayer, { demo: true });
        primaryPlayer.updateDemo(dt, track);
        return;
      }

      if (gameState.screen === 'EDITOR') {
        traffic.update(dt, track, primaryPlayer, { demo: true });
        primaryPlayer.updateDemo(dt, track);
        return;
      }

      const globalInput = input.globalState;
      const localP1Input = input.getPlayerInput(0);
      const playerInputs =
        lanState.role === 'host'
          ? [localP1Input, { ...lanState.remoteInput }]
          : input.inputs;
      if (lanState.role === 'host') {
        lanState.remoteInput.tauntTriggered = false;
      }

      // Cliente LAN envia seus controles ao Host (30 Hz ou mudança imediata) e recebe estado autoritativo
      if (lanState.role === 'client') {
        if (gameState.screen === 'COUNTDOWN' || gameState.screen === 'RACING') {
          if (globalInput.pauseTriggered) {
            togglePause();
            return;
          }
          if (gameState.isPaused) {
            return;
          }
          if (countdown.goFadeTimer > 0) {
            countdown.goFadeTimer = Math.max(0, countdown.goFadeTimer - dt);
            if (countdown.goFadeTimer === 0) hud.hideCountdown();
          }
          const sendKey = `${localP1Input.left ? 1 : 0}${localP1Input.right ? 1 : 0}${localP1Input.accelerate ? 1 : 0}${localP1Input.brake ? 1 : 0}${localP1Input.nitro ? 1 : 0}${localP1Input.tauntTriggered ? 1 : 0}`;
          lanState.inputSyncAcc += dt;
          if (sendKey !== lanState.lastSentInputKey || lanState.inputSyncAcc >= 1 / 30) {
            lanState.lastSentInputKey = sendKey;
            lanState.inputSyncAcc = 0;
            lanSession.send({
              type: 'client_input',
              left: localP1Input.left,
              right: localP1Input.right,
              accelerate: localP1Input.accelerate,
              brake: localP1Input.brake,
              nitro: localP1Input.nitro,
              tauntTriggered: localP1Input.tauntTriggered,
            });
          }
          reactions.update(dt);
        }
        return;
      }

      if (gameState.screen === 'COUNTDOWN') {
        if (globalInput.pauseTriggered) {
          togglePause();
          return;
        }
        if (gameState.isPaused) {
          if (globalInput.restartTriggered) restartRace();
          return;
        }

        traffic.update(dt, track, primaryPlayer, { frozen: true });
        for (let i = 0; i < players.length; i++) {
          players[i].updateCountdown(dt, playerInputs[i], i === 0 ? sound : null);
        }

        countdown.elapsed += dt;
        let countdownChanged = false;
        if (countdown.elapsed >= 3.0) {
          countdown.lastStep = 'GO';
          countdown.goFadeTimer = COUNTDOWN_GO_FADE_SECONDS;
          hud.setCountdown('GO');
          sound.playCountdownBeep(true);
          for (let i = 0; i < players.length; i++) {
            players[i].raceStarted = true;
          }
          gameState.screen = 'RACING';
          countdownChanged = true;
        } else if (countdown.elapsed >= 2.0 && countdown.lastStep !== '1') {
          countdown.lastStep = '1';
          hud.setCountdown('1');
          sound.playCountdownBeep(false);
          countdownChanged = true;
        } else if (countdown.elapsed >= 1.0 && countdown.lastStep !== '2') {
          countdown.lastStep = '2';
          hud.setCountdown('2');
          sound.playCountdownBeep(false);
          countdownChanged = true;
        }
        if (lanState.role === 'host') {
          lanState.stateSyncAcc += dt;
          if (countdownChanged || lanState.stateSyncAcc >= 1 / 30) {
            lanState.stateSyncAcc = 0;
            sendLanRaceStateSnapshot();
          }
        }
        return;
      }

      if (gameState.screen === 'FINISHED') {
        if (globalInput.restartTriggered) {
          restartRace();
          return;
        }
        traffic.update(dt, track, primaryPlayer);
        for (let i = 0; i < players.length; i++) {
          players[i].update(dt, playerInputs[i], track, i === 0 ? sound : null);
        }
        return;
      }

      if (globalInput.pauseTriggered) {
        togglePause();
        return;
      }
      if (gameState.isPaused) {
        if (globalInput.restartTriggered) {
          restartRace();
        }
        return;
      }

      if (countdown.goFadeTimer > 0) {
        countdown.goFadeTimer = Math.max(0, countdown.goFadeTimer - dt);
        if (countdown.goFadeTimer === 0) {
          hud.hideCountdown();
        }
      }

      if (IS_DEBUG_BUILD) {
        if (globalInput.nextCharacterTriggered) {
          cycleCharacter();
        }
        if (globalInput.faceDebugSlot) {
          const nextFace = FACE_DEBUG_SLOTS[globalInput.faceDebugSlot - 1];
          if (nextFace) {
            hud.setFaceState(nextFace, 2200, { force: true });
          }
        }
      }
      if (globalInput.restartTriggered) {
        restartRace();
        return;
      }

      // Atualiza rivais da IA uma única vez por frame (60 FPS constantes em 1P e 2P)
      traffic.update(dt, track, players);

      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        const pInput = playerInputs[i];
        const otherPlayers = players.length > 1 ? players.filter((_, idx) => idx !== i) : [];

        updatePlayer(p, pInput, dt, track, track.cars || [], otherPlayers, i === 0 ? sound : null);

        const raceEvents = p.consumeEvents();
        if (i === 0) {
          hud.handleRaceEvents(raceEvents);
        }

        const reactionEntityId = i === 0 ? PLAYER_REACTION_ID : p.id;

        // Pontos de extensão para futuras reações visuais flutuantes por evento de corrida
        for (let e = 0; e < raceEvents.length; e++) {
          const ev = raceEvents[e];
          if (ev.type === 'OVERTAKE') {
            // HOOK: reactions.triggerReaction(reactionEntityId, 'HAPPY');
          } else if (ev.type === 'OVERTAKEN' || ev.type === 'COLLISION') {
            // HOOK: reactions.triggerReaction(reactionEntityId, 'ANGRY');
          } else if (ev.type === 'NITRO_START') {
            // HOOK: reactions.triggerReaction(reactionEntityId, 'HEART');
          }
        }
        if (pInput.tauntTriggered) {
          // HOOK: reactions.triggerReaction(reactionEntityId, 'HAPPY');
        }

        // Gatilho de combustível baixo (<= 25%: 'pulse' amarelo | 0%: 'shake' vermelho intenso)
        const isFuelCritical = p.raceStarted && !p.isRaceFinished && p.fuel <= 25;
        reactions.setPersistentReaction(
          reactionEntityId,
          'LOW_FUEL',
          isFuelCritical,
          p.isOutOfFuel
            ? {
                animation: REACTION_ANIMATIONS.SHAKE,
                color: '#FF4F5E',
                glowColor: '#D92B3A',
              }
            : {
                animation: REACTION_ANIMATIONS.PULSE,
                color: '#FFD60A',
                glowColor: '#FF9E2C',
              },
        );
      }

      reactions.update(dt);

      if (lanState.role === 'host') {
        lanState.stateSyncAcc += dt;
        if (lanState.stateSyncAcc >= 1 / 30) {
          lanState.stateSyncAcc = 0;
          sendLanRaceStateSnapshot();
        }
      }

      // Encerramento em 2P: inicia timer de 10s assim que o 1º jogador cruza a chegada
      const anyFinished = players.some((p) => p.isRaceFinished);
      let allFinished = players.every((p) => p.isRaceFinished);

      if (players.length > 1 && anyFinished && !allFinished) {
        if (countdown.mpFinishTimer === null) {
          countdown.mpFinishTimer = MULTIPLAYER_FINISH_GRACE_SECONDS;
        } else {
          countdown.mpFinishTimer = Math.max(0, countdown.mpFinishTimer - dt);
          if (countdown.mpFinishTimer <= 0) {
            for (let i = 0; i < players.length; i++) {
              if (!players[i].isRaceFinished) {
                const others = players.filter((_, idx) => idx !== i);
                players[i].forceFinish(track, others);
              }
            }
            allFinished = true;
          }
        }
      }

      if (allFinished) {
        countdown.mpFinishTimer = null;
        reactions.clearAll();
        gameState.screen = 'FINISHED';
        syncTouchOverlayState();
        hud.lockModalInteraction(260);
        hud.hideCountdown();

        if (players.length >= 2) {
          const finalStandings = primaryPlayer._buildStandings(track, players.slice(1));
          hud.applyMultiplayerSummary(players, finalStandings);
          if (lanState.role === 'host' && lanSession.isOpen()) {
            lanSession.send({
              type: 'race_finish',
              players: players.map(serializePlayerForLan),
              standings: finalStandings,
            });
          }
        } else if (gameState.gameMode === GAME_MODES.CHAMPIONSHIP && championship.state.active) {
          const summary = championship.recordRoundResult(
            track,
            primaryPlayer.finalStandings,
            primaryPlayer.racePosition,
            primaryPlayer.isTimeOver,
          );
          hud.update(primaryPlayer, 60, track);
          hud.applyChampionshipSummary(summary);
          hud.setFaceState(summary.qualified ? FACE_STATES.WIN : FACE_STATES.LOSE, 0, {
            force: true,
          });
        }
      }
    },
    render: (_alpha, fps) => {
      if (gameState.isPaused) return;
      const primaryPlayer = getPrimaryPlayer();
      const inRaceView = gameState.screen !== 'SELECT' && gameState.screen !== 'EDITOR';
      const isLanRace = inRaceView && (lanState.role === 'host' || lanState.role === 'client') && players.length >= 2;

      let renderPlayers = inRaceView ? players : [primaryPlayer];
      let lanOtherPlayers = null;
      let activeHudPlayer = primaryPlayer;

      if (isLanRace) {
        if (lanState.role === 'client') {
          renderPlayers = [players[1]];
          lanOtherPlayers = [players[0]];
          activeHudPlayer = players[1];
        } else {
          renderPlayers = [players[0]];
          lanOtherPlayers = [players[1]];
          activeHudPlayer = players[0];
        }
      }

      const showControlsHint =
        gameState.screen === 'COUNTDOWN' ||
        (gameState.screen === 'RACING' && activeHudPlayer.totalRaceTime < 6.0);

      renderSplitScreen(ctx, canvas, renderPlayers, track, {
        roadRenderer: renderer,
        background,
        vehicleBundle,
        sceneryBundle,
        characterVehicles: assets.vehicles,
        characterFaces: assets.faces,
        reactionManager: reactions,
        otherPlayers: lanOtherPlayers,
        showSplitHud: inRaceView && !isLanRace && renderPlayers.length >= 2,
        showControlsHint,
        finishGraceTimer: countdown.mpFinishTimer,
      });

      if (inRaceView && (isLanRace || renderPlayers.length === 1)) {
        hud.update(activeHudPlayer, fps, track);
      } else if (inRaceView && renderPlayers.length >= 2) {
        hud._setText('fps', `${fps} FPS`);
      }
    },
  });

  loop.start();

  // Clean up on Vite HMR reload
  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      document.removeEventListener('fullscreenchange', syncFullscreenButton);
      window.removeEventListener('keydown', onFullscreenKeyDown);
      window.removeEventListener('resize', syncPortraitWarning);
      window.removeEventListener('orientationchange', syncPortraitWarning);
      if (heartbeatTimerId !== null) {
        window.clearInterval(heartbeatTimerId);
      }
      window.removeEventListener('pagehide', sendDesktopBye);
      if (navigator.keyboard && typeof navigator.keyboard.unlock === 'function') {
        try {
          navigator.keyboard.unlock();
        } catch {
          // Ignora
        }
      }
      delete window.testReaction;
      lanSession.disconnect();
      loop.stop();
      touch.detach();
      input.detach();
      gamepads.detach();
      characterSelect.detach();
    });
  }
}

bootstrap();
