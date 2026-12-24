import {
  DEFAULT_CHARACTER_ID,
  getAvailableCharacters,
  getCharacterById,
} from './config/characters.js';
import { GAME_CONFIG, IS_DEBUG_BUILD } from './config/constants.js';
import { PLAYER_REACTION_ID, REACTION_ANIMATIONS } from './config/reactions.js';
import { ALL_TRACK_SPRITES, FACE_STATES } from './config/sprites.js';
import { DEFAULT_TRACK_ID } from './config/tracks.js';
import { AssetLoader } from './engine/AssetLoader.js';
import { GameLoop } from './engine/GameLoop.js';
import { InputManager } from './engine/InputManager.js';
import { SoundManager } from './engine/SoundManager.js';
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
import { Player } from './world/Player.js';
import { TrackBuilder } from './world/TrackBuilder.js';
import { TrafficManager } from './world/TrafficManager.js';

const championship = new ChampionshipManager();

// Estado global do jogo ('SELECT' | 'EDITOR' | 'COUNTDOWN' | 'RACING' | 'FINISHED')
const gameState = {
  screen: 'SELECT',
  gameMode: GAME_MODES.SINGLE_RACE,
  isPaused: false,
  selectedCharacterId: DEFAULT_CHARACTER_ID,
  selectedTrackId: DEFAULT_TRACK_ID,
  editorTestTrack: null,
  championshipState: championship.state,
};

const COUNTDOWN_GO_FADE_SECONDS = 0.85;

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

  // Remove dicas de atalhos exclusivos de debug na versão release
  if (!IS_DEBUG_BUILD) {
    document.querySelectorAll('[data-debug-only]').forEach((el) => el.remove());
  }

  const fullscreenBtn = document.getElementById('fullscreen-btn');

  const syncFullscreenButton = () => {
    const isFs = Boolean(document.fullscreenElement);
    document.body.classList.toggle('is-fullscreen', isFs);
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

  const input = new InputManager();
  const sound = new SoundManager();
  const trackBuilder = new TrackBuilder();
  const initialTrackConfig = TrackStorage.getById(gameState.selectedTrackId);
  let track = trackBuilder.buildTrack(initialTrackConfig, {
    playerCharacterId: gameState.selectedCharacterId,
  });
  const traffic = new TrafficManager();
  const initialCharacter = getCharacterById(gameState.selectedCharacterId);
  const player = new Player(initialCharacter);
  player.reset(track);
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
    player.reset(track);
    renderer.resetEffects();
    reactions.clearAll();
    hud.resetTelemetry();
  }

  /**
   * Atualiza globalmente o personagem ativo: carro na pista, retrato na HUD,
   * frases de provocação e subtítulo do veículo.
   */
  async function selectCharacter(characterId, { showSelectExpression = true } = {}) {
    const character = getCharacterById(characterId);
    gameState.selectedCharacterId = character.id;

    player.setCharacter(character);
    hud.setCharacter(character);

    const { vehicle, face } = await assets.loadCharacterAssets(character);
    // Garante consistência caso outro personagem tenha sido selecionado durante o load
    if (gameState.selectedCharacterId !== character.id) return;

    vehicleBundle = vehicle;
    hud.setFaceBundle(face);
    if (showSelectExpression && gameState.screen === 'RACING') {
      hud.setFaceState(FACE_STATES.SELECT, 1400, { force: true });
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
    player.reset(track);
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
    gameState.screen = 'COUNTDOWN';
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
  ) {
    gameState.editorTestTrack = null;
    gameState.gameMode = mode === GAME_MODES.CHAMPIONSHIP ? GAME_MODES.CHAMPIONSHIP : GAME_MODES.SINGLE_RACE;
    hud.setEditorTestMode(false);

    const activeChar = getCharacterById(characterId);
    await selectCharacter(activeChar.id, { showSelectExpression: false });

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
    gameState.editorTestTrack = null;
    gameState.championshipState = championship.reset();
    hud.setChampionshipRoundInfo(null);
    hud.setEditorTestMode(false);
    countdown.elapsed = 0;
    countdown.lastStep = null;
    countdown.goFadeTimer = 0;
    hud.hideCountdown();
    trackEditor.hide();
    resetTrackAndPlayer();
    characterSelect.show(
      gameState.selectedCharacterId,
      gameState.selectedTrackId,
      gameState.gameMode,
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
    onModeChange: (mode) => {
      gameState.gameMode = mode;
      if (mode === GAME_MODES.CHAMPIONSHIP) {
        selectTrack(championship.state.trackOrder[0]);
      } else {
        selectTrack(gameState.selectedTrackId);
      }
      sound.playClick();
    },
    onSelectChange: (characterId) => {
      selectCharacter(characterId, { showSelectExpression: false });
      sound.playClick();
    },
    onTrackChange: (trackId) => {
      selectTrack(trackId);
      sound.playClick();
    },
    onConfirm: (characterId, trackId, mode) => {
      startRaceWithCharacter(characterId, trackId, mode);
    },
    onOpenEditor: () => {
      openTrackEditor();
    },
  });
  characterSelect.attach();
  characterSelect.show(gameState.selectedCharacterId, gameState.selectedTrackId, gameState.gameMode);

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
      if (gameState.screen === 'SELECT' || gameState.screen === 'EDITOR') {
        traffic.update(dt, track, player, { demo: true });
        player.updateDemo(dt, track);
        return;
      }

      if (gameState.screen === 'COUNTDOWN') {
        const inputState = input.state;
        if (inputState.pauseTriggered) {
          togglePause();
          return;
        }
        if (gameState.isPaused) {
          if (inputState.restartTriggered) restartRace();
          return;
        }

        traffic.update(dt, track, player, { frozen: true });
        player.updateCountdown(dt, inputState, sound);

        countdown.elapsed += dt;
        if (countdown.elapsed >= 3.0) {
          countdown.lastStep = 'GO';
          countdown.goFadeTimer = COUNTDOWN_GO_FADE_SECONDS;
          hud.setCountdown('GO');
          sound.playCountdownBeep(true);
          player.raceStarted = true;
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
        const inputState = input.state;
        if (inputState.restartTriggered) {
          restartRace();
          return;
        }
        traffic.update(dt, track, player);
        player.update(dt, inputState, track, sound);
        return;
      }

      const inputState = input.state;
      if (inputState.pauseTriggered) {
        togglePause();
        return;
      }
      if (gameState.isPaused) {
        if (inputState.restartTriggered) {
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
        if (inputState.nextCharacterTriggered) {
          cycleCharacter();
        }
        if (inputState.faceDebugSlot) {
          const nextFace = FACE_DEBUG_SLOTS[inputState.faceDebugSlot - 1];
          if (nextFace) {
            hud.setFaceState(nextFace, 2200, { force: true });
          }
        }
      }
      if (inputState.restartTriggered) {
        restartRace();
        return;
      }
      traffic.update(dt, track, player);
      player.update(dt, inputState, track, sound);
      const raceEvents = player.consumeEvents();
      hud.handleRaceEvents(raceEvents);

      // Pontos de extensão para futuras reações visuais flutuantes por evento de corrida
      for (let i = 0; i < raceEvents.length; i++) {
        const ev = raceEvents[i];
        if (ev.type === 'OVERTAKE') {
          // HOOK: reactions.triggerReaction(PLAYER_REACTION_ID, 'HAPPY');
        } else if (ev.type === 'OVERTAKEN' || ev.type === 'COLLISION') {
          // HOOK: reactions.triggerReaction(PLAYER_REACTION_ID, 'ANGRY');
        } else if (ev.type === 'NITRO_START') {
          // HOOK: reactions.triggerReaction(PLAYER_REACTION_ID, 'HEART');
        }
      }
      if (inputState.tauntTriggered) {
        // HOOK: reactions.triggerReaction(PLAYER_REACTION_ID, 'HAPPY');
      }

      // Gatilho de combustível baixo (<= 25%: 'pulse' amarelo | 0%: 'shake' vermelho intenso)
      const isFuelCritical = player.raceStarted && !player.isRaceFinished && player.fuel <= 25;
      reactions.setPersistentReaction(
        PLAYER_REACTION_ID,
        'LOW_FUEL',
        isFuelCritical,
        player.isOutOfFuel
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
      reactions.update(dt);

      if (player.isRaceFinished) {
        reactions.clearAll();
        gameState.screen = 'FINISHED';
        hud.hideCountdown();

        if (gameState.gameMode === GAME_MODES.CHAMPIONSHIP && championship.state.active) {
          const summary = championship.recordRoundResult(
            track,
            player.finalStandings,
            player.racePosition,
            player.isTimeOver,
          );
          hud.update(player, 60, track);
          hud.applyChampionshipSummary(summary);
          hud.setFaceState(summary.qualified ? FACE_STATES.WIN : FACE_STATES.LOSE, 0, {
            force: true,
          });
        }
      }
    },
    render: (_alpha, fps) => {
      if (gameState.isPaused) return;
      renderer.render(
        ctx,
        track,
        player,
        background,
        vehicleBundle,
        sceneryBundle,
        assets.vehicles,
        reactions,
      );
      if (gameState.screen !== 'SELECT' && gameState.screen !== 'EDITOR') {
        hud.update(player, fps, track);
      }
    },
  });

  loop.start();

  // Clean up on Vite HMR reload
  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      document.removeEventListener('fullscreenchange', syncFullscreenButton);
      delete window.testReaction;
      loop.stop();
      input.detach();
      characterSelect.detach();
    });
  }
}

bootstrap();
