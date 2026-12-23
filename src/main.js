import {
  DEFAULT_CHARACTER_ID,
  getAvailableCharacters,
  getCharacterById,
} from './config/characters.js';
import { GAME_CONFIG } from './config/constants.js';
import { ALL_TRACK_SPRITES, FACE_STATES } from './config/sprites.js';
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

// Estado global do jogo ('SELECT' -> 'RACING') e do personagem selecionado
const gameState = {
  screen: 'SELECT',
  selectedCharacterId: DEFAULT_CHARACTER_ID,
};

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
  let track = new TrackBuilder().buildTestTrack();
  const traffic = new TrafficManager();
  const initialCharacter = getCharacterById(gameState.selectedCharacterId);
  const player = new Player(initialCharacter);
  const background = new ParallaxBackground(canvas.width, canvas.height);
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
  hud.setMutedState(sound.muted);

  const assets = new AssetLoader('./cars', './faces');

  let vehicleBundle = null;
  let sceneryBundle = null;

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

  function restartRace() {
    track = new TrackBuilder().buildTestTrack();
    player.reset();
    hud.resetPortrait();
    input.clearJustPressed();
  }

  async function startRaceWithCharacter(characterId) {
    await selectCharacter(characterId, { showSelectExpression: false });
    restartRace();
    gameState.screen = 'RACING';
    characterSelect.hide();
    sound.playCheckpoint();
  }

  function openCharacterSelect() {
    gameState.screen = 'SELECT';
    track = new TrackBuilder().buildTestTrack();
    player.reset();
    hud.resetPortrait();
    input.clearJustPressed();
    characterSelect.show(gameState.selectedCharacterId);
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
    onConfirm: (characterId) => {
      startRaceWithCharacter(characterId);
    },
  });
  characterSelect.attach();
  characterSelect.show(gameState.selectedCharacterId);

  // Expõe helpers globais para testes rápidos e inspeção
  window.O3R_STATE = gameState;
  window.selectCharacter = selectCharacter;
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
        traffic.update(dt, track, player);
        player.updateDemo(dt, track);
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
        sound.playClick();
        return;
      }
      traffic.update(dt, track, player);
      player.update(dt, inputState, track, sound);
      hud.handleRaceEvents(player.consumeEvents());
    },
    render: (_alpha, fps) => {
      renderer.render(ctx, track, player, background, vehicleBundle, sceneryBundle);
      if (gameState.screen === 'RACING') {
        hud.update(player, fps);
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
