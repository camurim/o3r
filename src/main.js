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
import { SoundManager } from './engine/SoundManager.js';
import { renderSplitScreen } from './engine/splitScreenRenderer.js';
import { detectTouchDevice, TouchController } from './engine/TouchController.js';
import { TrackStorage } from './engine/TrackStorage.js';
import { ParallaxBackground } from './render/ParallaxBackground.js';
import { ReactionManager } from './render/reactionManager.js';
import { RoadRenderer } from './render/RoadRenderer.js';
import { CharacterSelectController } from './ui/CharacterSelectController.js';
import { HudController } from './ui/HudController.js';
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

  if (fullscreenBtn instanceof HTMLButtonElement) {
    fullscreenBtn.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        void document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        void document.exitFullscreen?.().catch(() => {});
      }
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

  function setPaused(paused) {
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

    hud.setPaused(next, ctxText);
    syncTouchOverlayState();
    input.clearJustPressed();
    sound.playClick();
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
  });
  characterSelect.attach();
  characterSelect.show(gameState.selectedCharacterId, gameState.selectedTrackId, gameState.gameMode);
  syncTouchOverlayState();

  // Botão físico/gesto Voltar do Android: pausa durante corrida e navega de volta nos menus
  const handleAndroidBackButton = () => {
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
      const playerInputs = input.inputs;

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
        if (countdown.elapsed >= 3.0) {
          countdown.lastStep = 'GO';
          countdown.goFadeTimer = COUNTDOWN_GO_FADE_SECONDS;
          hud.setCountdown('GO');
          sound.playCountdownBeep(true);
          for (let i = 0; i < players.length; i++) {
            players[i].raceStarted = true;
          }
          gameState.screen = 'RACING';
        } else if (countdown.elapsed >= 2.0 && countdown.lastStep !== '1') {
          countdown.lastStep = '1';
          hud.setCountdown('1');
          sound.playCountdownBeep(false);
        } else if (countdown.elapsed >= 1.0 && countdown.lastStep !== '2') {
          countdown.lastStep = '2';
          hud.setCountdown('2');
          sound.playCountdownBeep(false);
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
      const renderPlayers = inRaceView ? players : [primaryPlayer];
      const showControlsHint =
        gameState.screen === 'COUNTDOWN' ||
        (gameState.screen === 'RACING' && primaryPlayer.totalRaceTime < 6.0);

      renderSplitScreen(ctx, canvas, renderPlayers, track, {
        roadRenderer: renderer,
        background,
        vehicleBundle,
        sceneryBundle,
        characterVehicles: assets.vehicles,
        characterFaces: assets.faces,
        reactionManager: reactions,
        showSplitHud: inRaceView && renderPlayers.length >= 2,
        showControlsHint,
        finishGraceTimer: countdown.mpFinishTimer,
      });

      if (inRaceView && renderPlayers.length === 1) {
        hud.update(primaryPlayer, fps, track);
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
      loop.stop();
      touch.detach();
      input.detach();
      gamepads.detach();
      characterSelect.detach();
    });
  }
}

bootstrap();
