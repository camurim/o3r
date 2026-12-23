import { DEFAULT_CHARACTER_ID, getCharacterById } from './config/characters.js';
import { GAME_CONFIG } from './config/constants.js';
import { ALL_TRACK_SPRITES, FACE_STATES } from './config/sprites.js';
import { AssetLoader } from './engine/AssetLoader.js';
import { GameLoop } from './engine/GameLoop.js';
import { InputManager } from './engine/InputManager.js';
import { SoundManager } from './engine/SoundManager.js';
import { ParallaxBackground } from './render/ParallaxBackground.js';
import { RoadRenderer } from './render/RoadRenderer.js';
import { HudController } from './ui/HudController.js';
import { Player } from './world/Player.js';
import { TrackBuilder } from './world/TrackBuilder.js';
import { TrafficManager } from './world/TrafficManager.js';

const ACTIVE_CHARACTER = getCharacterById(DEFAULT_CHARACTER_ID);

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
  const track = new TrackBuilder().buildTestTrack();
  const traffic = new TrafficManager();
  const player = new Player();
  const background = new ParallaxBackground(canvas.width, canvas.height);
  const renderer = new RoadRenderer(canvas.width, canvas.height);
  const hud = new HudController({
    onToggleMute: () => sound.toggleMute(),
    onRestart: () => {
      player.reset();
      hud.resetPortrait();
      sound.playClick();
    },
  });
  hud.setCharacter(ACTIVE_CHARACTER);
  hud.setMutedState(sound.muted);

  // Expõe helper global para teste rápido via DevTools console
  window.setFaceState = (state, durationMs) =>
    hud.setFaceState(state, durationMs, { force: true });

  const assets = new AssetLoader('./cars', './faces');

  // Carrega a spritesheet do carro, os rostos do piloto e o catálogo de cenário/rivais em paralelo
  let vehicleBundle = null;
  let sceneryBundle = null;

  assets.loadCharacterAssets(ACTIVE_CHARACTER.id).then(({ vehicle, face }) => {
    vehicleBundle = vehicle;
    hud.setFaceBundle(face);
  });

  assets.loadSceneryCatalog(ALL_TRACK_SPRITES).then((bundle) => {
    sceneryBundle = bundle;
  });

  input.attach();

  const loop = new GameLoop({
    step: GAME_CONFIG.STEP,
    update: (dt) => {
      const inputState = input.state;
      if (inputState.faceDebugSlot) {
        const nextFace = FACE_DEBUG_SLOTS[inputState.faceDebugSlot - 1];
        if (nextFace) {
          hud.setFaceState(nextFace, 2200, { force: true });
        }
      }
      if (inputState.restartTriggered) {
        hud.resetPortrait();
      }
      traffic.update(dt, track, player);
      player.update(dt, inputState, track, sound);
      hud.handleRaceEvents(player.consumeEvents());
    },
    render: (_alpha, fps) => {
      renderer.render(ctx, track, player, background, vehicleBundle, sceneryBundle);
      hud.update(player, fps);
    },
  });

  loop.start();

  // Clean up on Vite HMR reload
  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      loop.stop();
      input.detach();
    });
  }
}

bootstrap();
