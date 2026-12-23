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
│   │   ├── characters.js       # Registro centralizado de personagens e extração do frame SELECT ([0, 0])
│   │   ├── constants.js        # Constantes de câmera, pista, física e parallax
│   │   ├── sprites.js          # Grades de carros/rostos (CAR_SPRITE_GRID, FACE_SPRITE_GRID, WHEEL_OFFSETS) e cenário
│   │   ├── theme.js            # Paleta @o3r_retro_arcade e esquema de cores base da pista
│   │   └── tracks.js           # Campeonato com 5 pistas oficiais em JSON declarativo e 5 paletas (TRACK_PALETTES)
│   ├── engine/
│   │   ├── AssetLoader.js      # Carregador de spritesheets em public/cars/, public/faces/ e cenário em public/assets/
│   │   ├── GameLoop.js         # Game loop com fixed timestep (rAF + delta clamping)
│   │   ├── InputManager.js     # Controles Setas + WASD + Q/Espaço/R com proteção contra scroll/blur
│   │   ├── SoundManager.js     # Efeitos sonoros retrô procedurais via Web Audio API + Mute
│   │   ├── TrackStorage.js     # Persistência local (localStorage) de pistas customizadas em JSON
│   │   └── math.js             # Projeção pseudo-3D, easing, colisão 1D e neblina exponencial
│   ├── render/
│   │   ├── ParallaxBackground.js # Céu pôr do sol, sol retrô, montanhas e skyline parallax
│   │   ├── RoadRenderer.js     # Renderização de segmentos, clip de colinas, fog, tráfego e jogador
│   │   └── SceneryRenderer.js  # Renderiza PNGs de public/assets/ ou placeholders geométricos
│   ├── ui/
│   │   ├── CharacterSelectController.js # Tela inicial de seleção de pilotos e pistas ('SELECT' -> 'COUNTDOWN' -> 'RACING' -> 'FINISHED')
│   │   ├── HudController.js    # HUD retrô (semáforo, placar, resultado/pódio 1º-10º, velocímetro LED, balão de fala)
│   │   ├── MinimapRenderer.js  # Minimapa 2D wireframe/neon e barra de progresso 0%->100% com os 10 pilotos
│   │   ├── PortraitController.js # Retrato animado e reativo do piloto estilo Doomguy (SELECT/NEUTRAL/ANGRY/LAUGH/WIN/LOSE)
│   │   └── TrackEditorController.js # Editor Visual de Pistas (criar, carregar, salvar, exportar/importar JSON e testar)
│   └── world/
│       ├── ChampionshipManager.js # Estado e pontuação do Campeonato World Tour (5 etapas, grid fixo de 10 pilotos)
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
| Alternar piloto (`Dick Bigodista` → `Mumú Roncador` → `Momó Rocha`) | `C` |
| Testar expressões do piloto na HUD (debug: `SELECT`, `NEUTRAL`, `ANGRY`, `LAUGH`, `WIN`, `LOSE`) | `1` a `6` |

## Scripts de Ciclo de Vida

Todos os scripts suportam `--help` e validam as dependências necessárias antes de executar.

| Etapa | Script Shell | Comando npm | Descrição |
| --- | --- | --- | --- |
| **Execução (dev)** | `./scripts/run.sh` | `npm run run` / `npm run dev` | Inicia o servidor de desenvolvimento Vite (padrão `http://127.0.0.1:5173`) |
| **Build** | `./scripts/build.sh` | `npm run build` | Gera o bundle otimizado de produção em `dist/` |
| **Deploy (local)** | `./scripts/deploy.sh` | `npm run deploy` | Compila e sobe o preview de produção em segundo plano (`http://127.0.0.1:4173`) |
| **Undeploy** | `./scripts/undeploy.sh` | `npm run undeploy` | Encerra a instância publicada e limpa artefatos de `.deploy/` (aceita `--clean-dist`) |
