package main

import (
	"context"
	"embed"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"runtime"
	"strconv"
	"sync"
	"sync/atomic"
	"syscall"
	"time"

	"github.com/gorilla/websocket"
)

//go:embed all:dist
var embeddedDist embed.FS

const (
	healthCheckTimeout     = 15 * time.Second
	healthCheckInterval    = 250 * time.Millisecond
	healthCheckSettleDelay = 200 * time.Millisecond

	// Quando o Edge/Chrome no Windows repassa a janela a outro processo e encerra o
	// processo lançador em < 4s, o servidor permanece ativo acompanhando o heartbeat.
	handoffInitialConnectTimeout = 30 * time.Second
	handoffIdleTimeout           = 7 * time.Second
)

// clientSession rastreia atividade da janela do jogo (/__o3r_ping e /__o3r_bye)
// para evitar que o servidor HTTP encerre prematuramente quando o Edge no Windows
// delega a janela para um processo em segundo plano e retorna exit code 0.
type clientSession struct {
	connected    atomic.Bool
	closedByPage atomic.Bool
	lastSeenNano atomic.Int64
	byeCh        chan struct{}
}

func newClientSession() *clientSession {
	return &clientSession{
		byeCh: make(chan struct{}),
	}
}

func (s *clientSession) MarkActivity() {
	s.connected.Store(true)
	s.lastSeenNano.Store(time.Now().UnixNano())
}

func (s *clientSession) MarkBye() {
	if s.closedByPage.CompareAndSwap(false, true) {
		close(s.byeCh)
	}
}

func (s *clientSession) WaitUntilClosed(ctx context.Context, connectTimeout, idleTimeout time.Duration) {
	if connectTimeout <= 0 {
		connectTimeout = handoffInitialConnectTimeout
	}
	if idleTimeout <= 0 {
		idleTimeout = handoffIdleTimeout
	}

	start := time.Now()
	ticker := time.NewTicker(250 * time.Millisecond)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-s.byeCh:
			// Pequena pausa para evitar encerrar durante um reload rápido (F5)
			select {
			case <-time.After(350 * time.Millisecond):
				return
			case <-ctx.Done():
				return
			}
		case <-ticker.C:
			if !s.connected.Load() {
				if time.Since(start) >= connectTimeout {
					return
				}
				continue
			}
			lastSeen := time.Unix(0, s.lastSeenNano.Load())
			if time.Since(lastSeen) >= idleTimeout {
				return
			}
		}
	}
}

var wsUpgrader = websocket.Upgrader{
	ReadBufferSize:  4096,
	WriteBufferSize: 16384,
	CheckOrigin: func(r *http.Request) bool {
		return true
	},
}

type lanPeer struct {
	conn *websocket.Conn
	mu   sync.Mutex
}

func (p *lanPeer) writeText(payload []byte) error {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.conn.WriteMessage(websocket.TextMessage, payload)
}

func (p *lanPeer) writeJSON(v any) error {
	data, err := json.Marshal(v)
	if err != nil {
		return err
	}
	return p.writeText(data)
}

type lanRoom struct {
	mu     sync.Mutex
	host   *lanPeer
	client *lanPeer
}

func (r *lanRoom) registerHost(p *lanPeer) (*lanPeer, bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	oldHost := r.host
	r.host = p
	return oldHost, r.client != nil
}

func (r *lanRoom) registerClient(p *lanPeer) (hasHost bool, alreadyFull bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.host == nil {
		return false, false
	}
	if r.client != nil {
		return true, true
	}
	r.client = p
	return true, false
}

func (r *lanRoom) getHost() *lanPeer {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.host
}

func (r *lanRoom) getClient() *lanPeer {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.client
}

func (r *lanRoom) remove(role string, p *lanPeer) *lanPeer {
	r.mu.Lock()
	defer r.mu.Unlock()
	if role == "host" && r.host == p {
		r.host = nil
		other := r.client
		r.client = nil
		return other
	}
	if role == "client" && r.client == p {
		r.client = nil
		return r.host
	}
	return nil
}

type serverInfo struct {
	IP    string `json:"ip"`
	Port  int    `json:"port"`
	URL   string `json:"url"`
	WsURL string `json:"wsUrl"`
}

func detectLocalIP() string {
	// Descobre a interface de saída padrão sem transmitir pacotes reais
	if conn, err := net.Dial("udp", "8.8.8.8:80"); err == nil {
		defer conn.Close()
		if addr, ok := conn.LocalAddr().(*net.UDPAddr); ok && addr.IP != nil {
			if ip4 := addr.IP.To4(); ip4 != nil && !ip4.IsLoopback() {
				return ip4.String()
			}
		}
	}

	ifaces, err := net.Interfaces()
	if err == nil {
		for _, iface := range ifaces {
			if iface.Flags&net.FlagUp == 0 || iface.Flags&net.FlagLoopback != 0 {
				continue
			}
			addrs, err := iface.Addrs()
			if err != nil {
				continue
			}
			for _, a := range addrs {
				var ip net.IP
				switch v := a.(type) {
				case *net.IPNet:
					ip = v.IP
				case *net.IPAddr:
					ip = v.IP
				}
				if ip4 := ip.To4(); ip4 != nil && !ip4.IsLoopback() {
					return ip4.String()
				}
			}
		}
	}

	return "127.0.0.1"
}

func listenWithFallback(startPort, maxAttempts int) (net.Listener, int, error) {
	if startPort < 0 || startPort > 65535 {
		return nil, 0, fmt.Errorf("porta inválida: %d (use 0 ou 1-65535)", startPort)
	}
	if startPort == 0 {
		ln, err := net.Listen("tcp", ":0")
		if err != nil {
			return nil, 0, err
		}
		return ln, ln.Addr().(*net.TCPAddr).Port, nil
	}
	if maxAttempts < 1 {
		maxAttempts = 1
	}

	var lastErr error
	for i := 0; i < maxAttempts; i++ {
		candidate := startPort + i
		if candidate > 65535 {
			break
		}
		ln, err := net.Listen("tcp", fmt.Sprintf(":%d", candidate))
		if err == nil {
			return ln, candidate, nil
		}
		lastErr = err
	}

	// Último fallback: deixa o SO escolher qualquer porta livre
	if ln, err := net.Listen("tcp", ":0"); err == nil {
		return ln, ln.Addr().(*net.TCPAddr).Port, nil
	}

	return nil, 0, fmt.Errorf("nenhuma porta disponível a partir de %d (%d tentativas): %w", startPort, maxAttempts, lastErr)
}

func attachLanEndpoints(mux *http.ServeMux, info serverInfo, room *lanRoom) {
	if room == nil {
		room = &lanRoom{}
	}

	// Endpoint com informações de rede local para exibir QR Code e IP na tela do Host
	mux.HandleFunc("/api/info", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Access-Control-Allow-Origin", "*")
		_ = json.NewEncoder(w).Encode(info)
	})

	// Endpoint WebSocket para salas LAN em tempo real (Host <-> Client)
	mux.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		role := r.URL.Query().Get("role")
		if role != "host" && role != "client" {
			http.Error(w, "role inválido (use host ou client)", http.StatusBadRequest)
			return
		}

		conn, err := wsUpgrader.Upgrade(w, r, nil)
		if err != nil {
			log.Printf("[ws] erro no upgrade (%s): %v", role, err)
			return
		}

		p := &lanPeer{conn: conn}
		defer conn.Close()

		if role == "host" {
			oldHost, hasClient := room.registerHost(p)
			if oldHost != nil {
				_ = oldHost.writeJSON(map[string]any{
					"type":    "error",
					"message": "Nova sala criada em outra aba.",
				})
				_ = oldHost.conn.Close()
			}

			_ = p.writeJSON(map[string]any{
				"type":    "room_created",
				"hostUrl": info.URL,
			})

			if hasClient {
				if client := room.getClient(); client != nil {
					_ = p.writeJSON(map[string]any{"type": "peer_joined"})
					_ = client.writeJSON(map[string]any{"type": "peer_joined"})
				}
			}
		} else {
			hasHost, alreadyFull := room.registerClient(p)
			if !hasHost {
				_ = p.writeJSON(map[string]any{
					"type":    "error",
					"message": "Nenhuma sala LAN aberta neste servidor. Crie a sala no Host primeiro.",
				})
				return
			}
			if alreadyFull {
				_ = p.writeJSON(map[string]any{
					"type":    "error",
					"message": "A sala LAN já está cheia (2 jogadores conectados).",
				})
				return
			}

			if host := room.getHost(); host != nil {
				_ = host.writeJSON(map[string]any{"type": "peer_joined"})
				_ = p.writeJSON(map[string]any{"type": "peer_joined"})
			}
		}

		for {
			msgType, payload, err := conn.ReadMessage()
			if err != nil {
				break
			}
			if msgType != websocket.TextMessage {
				continue
			}

			var target *lanPeer
			if role == "host" {
				target = room.getClient()
			} else {
				target = room.getHost()
			}

			if target != nil {
				if err := target.writeText(payload); err != nil {
					log.Printf("[ws] erro ao encaminhar mensagem (%s): %v", role, err)
				}
			}
		}

		if other := room.remove(role, p); other != nil {
			_ = other.writeJSON(map[string]any{"type": "peer_left"})
		}
	})
}

func newAppHandler(distFS fs.FS, session ...*clientSession) http.Handler {
	return newAppHandlerWithInfo(distFS, serverInfo{
		IP:    "127.0.0.1",
		Port:  8090,
		URL:   "http://127.0.0.1:8090",
		WsURL: "ws://127.0.0.1:8090/ws",
	}, session...)
}

func newAppHandlerWithInfo(distFS fs.FS, info serverInfo, session ...*clientSession) http.Handler {
	var activeSession *clientSession
	if len(session) > 0 {
		activeSession = session[0]
	}

	mux := http.NewServeMux()
	attachLanEndpoints(mux, info, &lanRoom{})
	mux.HandleFunc("/__o3r_ping", func(w http.ResponseWriter, r *http.Request) {
		if activeSession != nil {
			activeSession.MarkActivity()
		}
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(http.StatusNoContent)
	})
	mux.HandleFunc("/__o3r_bye", func(w http.ResponseWriter, r *http.Request) {
		if activeSession != nil {
			activeSession.MarkBye()
		}
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(http.StatusNoContent)
	})

	fileServer := http.FileServer(http.FS(distFS))
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		// Ignora o health-check interno (Header X-O3R-Healthcheck) para não contar como cliente
		if activeSession != nil && r.Header.Get("X-O3R-Healthcheck") == "" {
			activeSession.MarkActivity()
		}
		fileServer.ServeHTTP(w, r)
	})
	return mux
}

// waitForServerReady realiza polling HTTP leve (HEAD/GET) em url até o servidor
// responder com sucesso (2xx/3xx), evitando que o navegador abra antes do servidor
// local estar pronto (ex: varredura inicial do Windows Defender / Firewall).
func waitForServerReady(
	ctx context.Context,
	url string,
	timeout, interval, settleDelay time.Duration,
	serverErrCh <-chan error,
) error {
	if interval <= 0 {
		interval = healthCheckInterval
	}
	if timeout <= 0 {
		timeout = healthCheckTimeout
	}

	// Proxy: nil evita que proxies corporativos interceptem requisições para 127.0.0.1
	client := &http.Client{
		Timeout: 1 * time.Second,
		Transport: &http.Transport{
			Proxy:             nil,
			DisableKeepAlives: true,
		},
	}

	checkOnce := func(reqCtx context.Context) error {
		req, err := http.NewRequestWithContext(reqCtx, http.MethodHead, url, nil)
		if err != nil {
			return err
		}
		req.Header.Set("X-O3R-Healthcheck", "1")
		resp, err := client.Do(req)
		if err != nil {
			return err
		}
		_, _ = io.Copy(io.Discard, resp.Body)
		_ = resp.Body.Close()

		if resp.StatusCode == http.StatusMethodNotAllowed {
			reqGet, err := http.NewRequestWithContext(reqCtx, http.MethodGet, url, nil)
			if err != nil {
				return err
			}
			reqGet.Header.Set("X-O3R-Healthcheck", "1")
			respGet, err := client.Do(reqGet)
			if err != nil {
				return err
			}
			_, _ = io.Copy(io.Discard, respGet.Body)
			_ = respGet.Body.Close()
			if respGet.StatusCode >= 200 && respGet.StatusCode < 400 {
				return nil
			}
			return fmt.Errorf("status HTTP inesperado: %d", respGet.StatusCode)
		}

		if resp.StatusCode >= 200 && resp.StatusCode < 400 {
			return nil
		}
		return fmt.Errorf("status HTTP inesperado: %d", resp.StatusCode)
	}

	deadlineCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	var lastErr error
	ticker := time.NewTicker(interval)
	defer ticker.Stop()

	for {
		if err := checkOnce(deadlineCtx); err == nil {
			if settleDelay > 0 {
				select {
				case <-time.After(settleDelay):
				case <-ctx.Done():
					return ctx.Err()
				}
			}
			return nil
		} else {
			lastErr = err
		}

		select {
		case srvErr := <-serverErrCh:
			if srvErr != nil {
				return fmt.Errorf("o servidor local falhou ao iniciar: %w", srvErr)
			}
		case <-ctx.Done():
			return fmt.Errorf("inicialização cancelada pelo usuário: %w", ctx.Err())
		case <-deadlineCtx.Done():
			return fmt.Errorf(
				"tempo limite de %s excedido aguardando o servidor local em %s (último erro: %v)",
				timeout, url, lastErr,
			)
		case <-ticker.C:
		}
	}
}

func shutdownServer(srv *http.Server) {
	if srv == nil {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	if err := srv.Shutdown(ctx); err != nil {
		_ = srv.Close()
	}
}

func main() {
	// Janelas nativas (GTK/Cocoa/Win32) exigem execução na thread principal do SO
	runtime.LockOSThread()

	defaultPort := 8090
	if envPort := os.Getenv("PORT"); envPort != "" {
		if parsed, err := strconv.Atoi(envPort); err == nil && parsed > 0 {
			defaultPort = parsed
		}
	}

	portFlag := flag.Int("port", defaultPort, "Porta HTTP inicial do O3R (incrementa automaticamente se ocupada)")
	serverOnlyFlag := flag.Bool("server", false, "Executar apenas o servidor local sem abrir janela nativa")
	debugFlag := flag.Bool("debug", false, "Habilitar DevTools na janela nativa")
	flag.Parse()

	distFS, err := fs.Sub(embeddedDist, "dist")
	if err != nil {
		log.Fatalf("Erro ao carregar assets embutidos dist/: %v", err)
	}

	requestedPort := *portFlag
	ln, port, err := listenWithFallback(requestedPort, 100)
	if err != nil {
		log.Fatalf("Erro ao abrir porta %d: %v", requestedPort, err)
	}
	if requestedPort != 0 && port != requestedPort {
		log.Printf("Porta %d indisponível; usando porta alternativa %d.", requestedPort, port)
	}

	localIP := detectLocalIP()
	localURL := fmt.Sprintf("http://127.0.0.1:%d", port)
	lanURL := fmt.Sprintf("http://%s:%d", localIP, port)
	wsURL := fmt.Sprintf("ws://%s:%d/ws", localIP, port)
	info := serverInfo{
		IP:    localIP,
		Port:  port,
		URL:   lanURL,
		WsURL: wsURL,
	}

	session := newClientSession()
	srv := &http.Server{Handler: newAppHandlerWithInfo(distFS, info, session)}

	appCtx, stopSignals := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stopSignals()

	fmt.Println("==========================================")
	fmt.Println("  O3R — OutOfOffice Racers (Desktop/LAN)")
	fmt.Println("==========================================")
	fmt.Printf("  Local: %s\n", localURL)
	fmt.Printf("  LAN:   %s\n", lanURL)
	fmt.Println("==========================================")

	if *serverOnlyFlag {
		fmt.Println("Modo servidor ativo (-server). Pressione Ctrl+C para encerrar.")
		go func() {
			<-appCtx.Done()
			shutdownServer(srv)
		}()
		if err := srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("Erro ao iniciar servidor HTTP: %v", err)
		}
		return
	}

	serverErrCh := make(chan error, 1)
	go func() {
		if err := srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			serverErrCh <- err
		}
	}()
	defer shutdownServer(srv)

	fmt.Printf("Aguardando servidor local responder em %s...\n", localURL)
	if err := waitForServerReady(
		appCtx,
		localURL,
		healthCheckTimeout,
		healthCheckInterval,
		healthCheckSettleDelay,
		serverErrCh,
	); err != nil {
		fmt.Fprintf(os.Stderr, "\n[ERRO] Não foi possível iniciar o servidor local do O3R:\n  %v\n", err)
		fmt.Fprintf(os.Stderr, "Verifique se o Firewall/Antivírus bloqueou a porta %d e tente novamente.\n", port)
		shutdownServer(srv)
		os.Exit(1)
	}

	if err := runDesktopWindow(appCtx, localURL, *debugFlag, session); err != nil {
		log.Printf("Aviso: %v", err)
		fmt.Printf("Servidor continua ativo. Acesse manualmente: %s (Pressione Ctrl+C para encerrar)\n", localURL)
		<-appCtx.Done()
	}
}
