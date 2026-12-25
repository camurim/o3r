package main

import (
	"context"
	"embed"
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
	"sync/atomic"
	"syscall"
	"time"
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

func listenWithFallback(startPort, maxAttempts int) (net.Listener, int, error) {
	if startPort < 0 || startPort > 65535 {
		return nil, 0, fmt.Errorf("porta inválida: %d (use 0 ou 1-65535)", startPort)
	}
	if startPort == 0 {
		ln, err := net.Listen("tcp", "127.0.0.1:0")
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
		ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", candidate))
		if err == nil {
			return ln, candidate, nil
		}
		lastErr = err
	}

	// Último fallback: deixa o SO escolher qualquer porta livre em loopback
	if ln, err := net.Listen("tcp", "127.0.0.1:0"); err == nil {
		return ln, ln.Addr().(*net.TCPAddr).Port, nil
	}

	return nil, 0, fmt.Errorf("nenhuma porta disponível a partir de %d (%d tentativas): %w", startPort, maxAttempts, lastErr)
}

func newAppHandler(distFS fs.FS, session ...*clientSession) http.Handler {
	var activeSession *clientSession
	if len(session) > 0 {
		activeSession = session[0]
	}

	mux := http.NewServeMux()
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

	localURL := fmt.Sprintf("http://127.0.0.1:%d", port)
	session := newClientSession()
	srv := &http.Server{Handler: newAppHandler(distFS, session)}

	appCtx, stopSignals := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stopSignals()

	fmt.Println("==========================================")
	fmt.Println("  O3R — OutOfOffice Racers (Desktop)")
	fmt.Println("==========================================")
	fmt.Printf("  Local: %s\n", localURL)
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
