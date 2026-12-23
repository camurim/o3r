# O3R — OutOfOffice Racers

Jogo de corrida arcade pseudo-3D inspirado em **OutRun** e **Top Gear**, com temática cômica estilo *Wacky Races* e identidade visual retrô pôr do sol (`@o3r_retro_arcade`).

- **Identificador da aplicação:** `dev.carlosamorim.o3r`
- **Referência técnica (somente leitura):** `road_racing/` (preservada sem alterações)

## Stack & Arquitetura

- **Runtime:** HTML5 Canvas 2D + JavaScript ES6+ modular (`type="module"`)
- **Tooling / Bundler:** [Vite](https://vite.dev/)
- **Estilização:** CSS3 com paleta `@o3r_retro_arcade` e Google Fonts (`Russo One` + `Chakra Petch`)

### Estrutura de Pastas

```text
o3r/
├── index.html                  # Tela principal, HUD e canvas responsivo 16:9
├── style.css                   # Identidade visual @o3r_retro_arcade + overlay CRT
├── package.json                # Dependências e scripts npm
├── vite.config.js              # Configuração Vite
├── scripts/                    # Scripts de ciclo de vida (run, build, deploy, undeploy)
├── src/
│   ├── main.js                 # Bootstrap da aplicação e ciclo de vida HMR
│   ├── config/
│   │   ├── constants.js        # Constantes de câmera, pista, física e parallax
│   │   ├── sprites.js          # Grade 3x2 de carros (CAR_SPRITE_GRID) e catálogo de cenário/rivais
│   │   └── theme.js            # Paleta @o3r_retro_arcade e esquema de cores da pista
│   ├── engine/
│   │   ├── AssetLoader.js      # Carregador de spritesheets 3x2 em public/cars/<characterId>.png e cenário em public/assets/
│   │   ├── GameLoop.js         # Game loop com fixed timestep (rAF + delta clamping)
│   │   ├── InputManager.js     # Controles Setas + WASD + Q/Espaço/R com proteção contra scroll/blur
│   │   ├── SoundManager.js     # Efeitos sonoros retrô procedurais via Web Audio API + Mute
│   │   └── math.js             # Projeção pseudo-3D, easing, colisão 1D e neblina exponencial
│   ├── render/
│   │   ├── ParallaxBackground.js # Céu pôr do sol, sol retrô, montanhas e skyline parallax
│   │   ├── RoadRenderer.js     # Renderização de segmentos, clip de colinas, fog, tráfego e jogador
│   │   └── SceneryRenderer.js  # Renderiza PNGs de public/assets/ ou placeholders geométricos
│   ├── ui/
│   │   └── HudController.js    # HUD retrô (velocímetro LED, marchas, timer OutRun, balão de fala)
│   └── world/
│       ├── Player.js           # Física arcade, colisões, marchas, checkpoints e provocações
│       ├── TrackBuilder.js     # Gerador procedimental da pista, cenário e rivais
│       └── TrafficManager.js   # IA simples e movimentação de carros rivais na pista
└── road_racing/                # Referência técnica original (intocada)
```

## Pré-requisitos

- **Node.js** 18+ e **npm**

## Controles

| Ação | Teclas |
| --- | --- |
| Acelerar | `W` ou `↑` |
| Frear | `S` ou `↓` |
| Virar à esquerda | `A` ou `←` |
| Virar à direita | `D` ou `→` |
| Provocação (quebra da 4ª parede olhando para trás + balão de fala por 1.5s) | `Q` ou `Espaço` |
| Reiniciar corrida | `R` |

## Scripts de Ciclo de Vida

Todos os scripts suportam `--help` e validam as dependências necessárias antes de executar.

| Etapa | Script Shell | Comando npm | Descrição |
| --- | --- | --- | --- |
| **Execução (dev)** | `./scripts/run.sh` | `npm run run` / `npm run dev` | Inicia o servidor de desenvolvimento Vite (padrão `http://127.0.0.1:5173`) |
| **Build** | `./scripts/build.sh` | `npm run build` | Gera o bundle otimizado de produção em `dist/` |
| **Deploy (local)** | `./scripts/deploy.sh` | `npm run deploy` | Compila e sobe o preview de produção em segundo plano (`http://127.0.0.1:4173`) |
| **Undeploy** | `./scripts/undeploy.sh` | `npm run undeploy` | Encerra a instância publicada e limpa artefatos de `.deploy/` (aceita `--clean-dist`) |
