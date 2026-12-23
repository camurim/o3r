import {
  DEFAULT_CHARACTER_ID,
  getAvailableCharacters,
  getCharacterById,
} from './config/characters.js';
import { GAME_CONFIG } from './config/constants.js';
import { ALL_TRACK_SPRITES, FACE_STATES } from './config/sprites.js';
import { DEFAULT_TRACK_ID, getTrackById } from './config/tracks.js';
import { AssetLoader } from './engine/AssetLoader.js';
import { GameLoop } from './engine/GameLoop.js';
import { InputManager } from './engine/InputManager.js';
import { SoundManager } from './engine/SoundManager.js';
import { ParallaxBackground } from './render/ParallaxBackground.js';
import { RoadRenderer } from './render/RoadRenderer.js';
import { CharacterSelectController } from './ui/CharacterSelectController.js';
import { HudController } from './ui/HudController.js';
import { Player } from './world/Player.js';
import { TrackBuilder } from './world/TrackBuilder.js';
import { TrafficManager } from './world/TrafficManager.js';

// Estado global do jogo ('SELECT' -> 'COUNTDOWN' -> 'RACING' -> 'FINISHED'), personagem e pista selecionados
const gameState = {
  screen: 'SELECT',
  selectedCharacterId: DEFAULT_CHARACTER_ID,
  selectedTrackId: DEFAULT_TRACK_ID,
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
  const input = new InputManager();
  const sound = new SoundManager();
  const trackBuilder = new TrackBuilder();
  const initialTrackConfig = getTrackById(gameState.selectedTrackId);
  let track = trackBuilder.buildTrack(initialTrackConfig, {
    playerCharacterId: gameState.selectedCharacterId,
  });
  const traffic = new TrafficManager();
  const initialCharacter = getCharacterById(gameState.selectedCharacterId);
  const player = new Player(initialCharacter);
  player.reset(track);
  const background = new ParallaxBackground(canvas.width, canvas.height, track.palette);
  const renderer = new RoadRenderer(canvas.width, canvas.height);
  const hud = new HudController({
    onToggleMute: () => sound.toggleMute(),
    onRestart: () => {
      restartRace();
      sound.playClick();
    },
    onSwitchPilot: () => {
      openCharacterSelect();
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
    const trackConfig = getTrackById(trackId);
    gameState.selectedTrackId = trackConfig.id;
    track = trackBuilder.buildTrack(trackConfig, {
      playerCharacterId: gameState.selectedCharacterId,
    });
    background.setPalette(track.palette);
    hud.setTrack(track);
    player.reset(track);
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

  function resetTrackAndPlayer() {
    const trackConfig = getTrackById(gameState.selectedTrackId);
    track = trackBuilder.buildTrack(trackConfig, {
      playerCharacterId: gameState.selectedCharacterId,
    });
    background.setPalette(track.palette);
    hud.setTrack(track);
    player.reset(track);
    hud.resetPortrait();
    input.clearJustPressed();
  }

  function startCountdown() {
    resetTrackAndPlayer();
    countdown.elapsed = 0;
    countdown.lastStep = '3';
    countdown.goFadeTimer = 0;
    gameState.screen = 'COUNTDOWN';
    hud.setCountdown('3');
    sound.playCountdownBeep(false);
  }

  function restartRace() {
    startCountdown();
  }

  async function startRaceWithCharacter(characterId, trackId = gameState.selectedTrackId) {
    gameState.selectedTrackId = getTrackById(trackId).id;
    await selectCharacter(characterId, { showSelectExpression: false });
    characterSelect.hide();
    startCountdown();
  }

  function openCharacterSelect() {
    gameState.screen = 'SELECT';
    countdown.elapsed = 0;
    countdown.lastStep = null;
    countdown.goFadeTimer = 0;
    hud.hideCountdown();
    resetTrackAndPlayer();
    characterSelect.show(gameState.selectedCharacterId, gameState.selectedTrackId);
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

  const characterSelect = new CharacterSelectController({
    onSelectChange: (characterId) => {
      selectCharacter(characterId, { showSelectExpression: false });
      sound.playClick();
    },
    onTrackChange: (trackId) => {
      selectTrack(trackId);
      sound.playClick();
    },
    onConfirm: (characterId, trackId) => {
      startRaceWithCharacter(characterId, trackId);
    },
  });
  characterSelect.attach();
  characterSelect.show(gameState.selectedCharacterId, gameState.selectedTrackId);

  // Expõe helpers globais para testes rápidos e inspeção
  window.O3R_STATE = gameState;
  window.selectCharacter = selectCharacter;
  window.selectTrack = selectTrack;
  window.openCharacterSelect = openCharacterSelect;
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
      if (gameState.screen === 'SELECT') {
        traffic.update(dt, track, player, { demo: true });
        player.updateDemo(dt, track);
        return;
      }

      if (gameState.screen === 'COUNTDOWN') {
        const inputState = input.state;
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

      if (countdown.goFadeTimer > 0) {
        countdown.goFadeTimer = Math.max(0, countdown.goFadeTimer - dt);
        if (countdown.goFadeTimer === 0) {
          hud.hideCountdown();
        }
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
      if (inputState.nextCharacterTriggered) {
        cycleCharacter();
      }
      if (inputState.faceDebugSlot) {
        const nextFace = FACE_DEBUG_SLOTS[inputState.faceDebugSlot - 1];
        if (nextFace) {
          hud.setFaceState(nextFace, 2200, { force: true });
        }
      }
      if (inputState.restartTriggered) {
        restartRace();
        return;
      }
      traffic.update(dt, track, player);
      player.update(dt, inputState, track, sound);
      hud.handleRaceEvents(player.consumeEvents());

      if (player.isRaceFinished) {
        gameState.screen = 'FINISHED';
        hud.hideCountdown();
      }
    },
    render: (_alpha, fps) => {
      renderer.render(
        ctx,
        track,
        player,
        background,
        vehicleBundle,
        sceneryBundle,
        assets.vehicles,
      );
      if (gameState.screen !== 'SELECT') {
        hud.update(player, fps, track);
      }
    },
  });

  loop.start();

  // Clean up on Vite HMR reload
  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      loop.stop();
      input.detach();
      characterSelect.detach();
    });
  }
}

bootstrap();
