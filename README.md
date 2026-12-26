<p align="center">
  <img src="./o3r_header.jpeg" alt="O3R — OutOfOffice Racers" width="100%" />
</p>

# O3R — OutOfOffice Racers

Jogo de corrida arcade pseudo-3D inspirado em **OutRun** e **Top Gear**, com temática cômica estilo *Wacky Races* e identidade visual retrô pôr do sol (`@o3r_retro_arcade`).

- **Identificador da aplicação:** `dev.carlosamorim.o3r`
- **Referência técnica (somente leitura):** `road_racing/` (preservada sem alterações)

## Stack & Arquitetura

- **Runtime Web:** HTML5 Canvas 2D + JavaScript ES6+ modular (`type="module"`)
- **Tooling / Bundler:** [Vite](https://vite.dev/)
- **Executável Nativo (Linux & Windows):** Go 1.24 (`main.go` + `window.go`) usando **apenas a biblioteca padrão do Go** (`//go:embed all:dist`, `CGO_ENABLED=0`, zero dependências externas), abrindo a aplicação em janela dedicada (*app mode* Chromium/Edge/Chrome/Brave) com fallback para o navegador padrão
- **Estilização:** CSS3 com paleta `@o3r_retro_arcade` e Google Fonts (`Russo One` + `Chakra Petch`)

### Estrutura de Pastas

```text
o3r/
├── go.mod                      # Módulo Go (zero dependências externas)
├── main.go                     # Servidor HTTP local com assets embutidos (//go:embed all:dist)
├── window.go                   # Lançador de janela nativa desktop (Linux, Windows e macOS)
├── main_test.go                # Testes unitários Go (fallback de porta e assets embutidos)
├── Makefile                    # Alvos rápidos de desenvolvimento, build nativo e testes
├── index.html                  # Tela principal, HUD, tela de seleção e editor de pistas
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

- **Node.js** 18+ e **npm** (para desenvolvimento e build do bundle web)
- **Go** 1.24+ (apenas para compilar os executáveis nativos `o3r` e `o3r.exe`; o usuário final não precisa de Node nem Go)

## Controles

| Ação | Teclas |
| --- | --- |
| Acelerar | `W` ou `↑` |
| Frear | `S` ou `↓` |
| Virar à esquerda | `A` ou `←` |
| Virar à direita | `D` ou `→` |
| Provocação (quebra da 4ª parede olhando para trás + balão de fala por 1.5s) | `Q` ou `Espaço` |
| Pausar / Retomar corrida (Menu de Pausa e retorno à Tela de Título) | `ESC` ou `P` |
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

## Build Nativo (Linux e Windows)

Os executáveis nativos embutem todo o bundle `dist/` em um único binário estático (`CGO_ENABLED=0`), sem dependências externas de runtime.

| Alvo | Linux / macOS | Windows (PowerShell) | Makefile |
| --- | --- | --- | --- |
| **Bundle Web (`dist/`)** | `./scripts/build-web.sh` | `.\scripts\build-web.ps1` | `make build-web` |
| **Executável Linux (`o3r`)** | `./scripts/build-go.sh linux` | `.\scripts\build-go.ps1 -Target linux` | `make build-linux` |
| **Executável Windows (`o3r.exe`)** | `./scripts/build-go.sh windows` | `.\scripts\build-go.ps1 -Target windows` | `make build-windows` |
| **Build Completo (Linux + Windows)** | `./scripts/build-all.sh all` | `.\scripts\build-all.ps1 -Target all` | `make build-all` |
| **Instalador Windows 64-bit (NSIS)** | `./scripts/package-windows-installer.sh` | `.\scripts\package-windows-installer.ps1` | `make package-windows-installer` |
| **Pacotes de Release (Linux + Win + macOS)** | `./scripts/package-releases.sh all` | — | `make package` |
| **Publicar Release (GitHub Actions)** | `./scripts/release.sh v0.1.0` | — | `make release TAG=v0.1.0` |
| **Testes Go** | `go test -v ./...` | `go test -v ./...` | `make test-go` |
| **Instalar / Desinstalar no Linux** | `./scripts/install-linux.sh` / `./scripts/uninstall-linux.sh` | — | `make install-linux` / `make uninstall-linux` |

### CI/CD e Releases (GitHub Actions)

- **CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)):** executado em push/PR para `main`/`master`; valida `npm run build`, `go test ./...`, cross-compilation (`linux/amd64`, `windows/amd64`, `darwin/arm64`) e geração do instalador Windows NSIS.
- **Release ([.github/workflows/release.yml](.github/workflows/release.yml)):** disparado ao enviar uma tag `v*` (ou manualmente via *Run workflow*); empacota e publica automaticamente `o3r-windows-amd64-setup.exe`, `o3r-windows-amd64.zip`, `o3r-linux-amd64.tar.gz`, `o3r-macos-arm64.tar.gz` e `SHA256SUMS.txt` no GitHub Releases.

### Ícones por Plataforma

- **Web / PWA:** `public/favicon.ico`, `public/icons/icon-{16,32,180,192,512}.png` e `public/manifest.webmanifest`.
- **Windows (`o3r.exe`):** ícone multi-resolução `packaging/icons/o3r.ico` embutido automaticamente no executável via `packaging/windows/o3r.rc` (`rsrc_windows_amd64.syso`).
- **Linux Desktop:** ícones `packaging/icons/o3r-{48,128,256,512}.png` e `packaging/linux/o3r.desktop` (`StartupWMClass=o3r`), instalados via `make install-linux`.

### Flags de Execução do Binário (`./o3r` ou `o3r.exe`)

- `-port <numero>`: porta HTTP local inicial (padrão `8090`; busca automaticamente outra porta livre se ocupada).
- `-server`: executa apenas o servidor HTTP local sem abrir a janela desktop.
- `-debug`: habilita logs detalhados e abre DevTools na janela do aplicativo.

## Android e Controles Touch

O jogo inclui suporte oficial para Android via **Capacitor** (`dev.carlosamorim.o3r`), orientação paisagem fixa (`sensorLandscape`), tela cheia imersiva e um **overlay multi-touch** modular (`src/engine/TouchController.js`) com:

- **Direção (◀ / ▶):** pad esquerdo com suporte a deslize contínuo (*slide-to-steer*).
- **Aceleração e Freio (`ACEL` / `FREIO`), `NITRO` (⚡) e Provocação (`TAUNT` 😈):** botões independentes com rastreamento multi-touch simultâneo.
- **Botão `Touch: AUTO / ON / OFF`** no cabeçalho para testar o overlay touch diretamente no desktop.
- **Proteção de Menus Touch:** bloqueio de cliques fantasma em transições de tela e prevenção de seleção acidental ao arrastar os carrosséis de pilotos e pistas.

### Comandos Android

| Comando | Descrição |
|---|---|
| `make android-sync` / `npm run android:sync` | Compila o bundle web e sincroniza `dist/` com `android/` |
| `make android-apk-debug` / `./scripts/build-android.sh --debug` | Gera o APK Debug instalável em `dist-android/o3r-android-debug.apk` |
| `make android-apk-release` / `./scripts/build-android.sh --release` | Gera o APK Release (assinado se `android/keystore.properties` estiver presente) |
| `make android-install` / `./scripts/install-android.sh` | Compila e instala o APK no dispositivo/emulador conectado via `adb` |
| `make android-uninstall` / `./scripts/uninstall-android.sh` | Remove `dev.carlosamorim.o3r` do dispositivo/emulador via `adb` |

No GitHub Actions, o workflow `.github/workflows/release.yml` compila automaticamente o APK Android (assinado via secrets `ANDROID_KEYSTORE_*` ou Debug instalável como fallback) e o anexa à GitHub Release ao publicar tags `v*`.

## Multiplayer em Rede Local (LAN + QR Code)

O3R suporta corridas **2 Jogadores em Rede Local (Wi-Fi)** entre **Desktop (Linux/Windows/macOS), Navegador Web e Android**, com tela cheia independente para cada piloto:

- **Criar Sala (Host / P1):** abra o executável desktop (ou `./o3r -server`), clique em **🌐 LAN (WI-FI)** → **CRIAR SALA LAN**. O jogo exibe o **QR Code** (`o3r://join?ip=<IP>:<PORTA>`) e o endereço IP na rede local.
- **Entrar na Sala (Client / P2):** clique em **🌐 LAN (WI-FI)** → **📷 LER QR CODE DA SALA** (leitor nativo Google ML Kit no Android ou câmera web `jsQR` no Desktop/Navegador) ou digite o `IP:PORTA` manualmente. Também é possível apontar a câmera nativa do Android diretamente para o QR Code (Deep Link `o3r://join`).
