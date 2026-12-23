import { GAME_CONFIG } from './config/constants.js';
import { AssetLoader } from './engine/AssetLoader.js';
import { GameLoop } from './engine/GameLoop.js';
import { InputManager } from './engine/InputManager.js';
import { SoundManager } from './engine/SoundManager.js';
import { ParallaxBackground } from './render/ParallaxBackground.js';
import { RoadRenderer } from './render/RoadRenderer.js';
import { HudController } from './ui/HudController.js';
import { Player } from './world/Player.js';
import { TrackBuilder } from './world/TrackBuilder.js';

const PLAYER_VEHICLE_PREFIX = 'dickbigodista';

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
  const player = new Player();
  const background = new ParallaxBackground(canvas.width, canvas.height);
  const renderer = new RoadRenderer(canvas.width, canvas.height);
  const hud = new HudController({
    onToggleMute: () => sound.toggleMute(),
    onRestart: () => {
      player.reset();
      sound.playClick();
    },
  });
  hud.setMutedState(sound.muted);

  const assets = new AssetLoader('./cars');

  // Inicia o loop imediatamente (com fallback seguro) e ativa os sprites assim que carregarem
  let vehicleBundle = null;
  assets.loadVehicleSprites(PLAYER_VEHICLE_PREFIX).then((bundle) => {
    vehicleBundle = bundle;
  });

  input.attach();

  const loop = new GameLoop({
    step: GAME_CONFIG.STEP,
    update: (dt) => {
      player.update(dt, input.state, track, sound);
    },
    render: (_alpha, fps) => {
      renderer.render(ctx, track, player, background, vehicleBundle);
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
