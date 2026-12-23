package main

import (
	"embed"
	"errors"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"runtime"
	"strconv"
)

//go:embed all:dist
var embeddedDist embed.FS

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

func newAppHandler(distFS fs.FS) http.Handler {
	mux := http.NewServeMux()
	fileServer := http.FileServer(http.FS(distFS))
	mux.Handle("/", fileServer)
	return mux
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
	srv := &http.Server{Handler: newAppHandler(distFS)}

	fmt.Println("==========================================")
	fmt.Println("  O3R — OutOfOffice Racers (Desktop)")
	fmt.Println("==========================================")
	fmt.Printf("  Local: %s\n", localURL)
	fmt.Println("==========================================")

	if *serverOnlyFlag {
		fmt.Println("Modo servidor ativo (-server). Pressione Ctrl+C para encerrar.")
		if err := srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("Erro ao iniciar servidor HTTP: %v", err)
		}
		return
	}

	go func() {
		if err := srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Printf("Erro no servidor HTTP: %v", err)
		}
	}()

	if err := runDesktopWindow(localURL, *debugFlag); err != nil {
		log.Printf("Aviso: %v", err)
		fmt.Printf("Servidor continua ativo. Acesse manualmente: %s\n", localURL)
		select {}
	}

	_ = srv.Close()
}
