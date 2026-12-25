package main

import (
	"context"
	"fmt"
	"io"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"
)

type tailBuffer struct {
	mu  sync.Mutex
	max int
	buf []byte
}

func (t *tailBuffer) Write(p []byte) (int, error) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.max <= 0 {
		return len(p), nil
	}
	if len(p) >= t.max {
		t.buf = append(t.buf[:0], p[len(p)-t.max:]...)
		return len(p), nil
	}
	if len(t.buf)+len(p) > t.max {
		overflow := len(t.buf) + len(p) - t.max
		t.buf = append(t.buf[overflow:], p...)
	} else {
		t.buf = append(t.buf, p...)
	}
	return len(p), nil
}

func (t *tailBuffer) String() string {
	t.mu.Lock()
	defer t.mu.Unlock()
	return strings.TrimSpace(string(t.buf))
}

func findAppRuntimes() []string {
	var found []string
	seen := make(map[string]bool)

	addPath := func(path string) {
		if path == "" {
			return
		}
		key := path
		if resolved, err := filepath.EvalSymlinks(path); err == nil {
			key = resolved
		}
		if seen[key] {
			return
		}
		seen[key] = true
		found = append(found, path)
	}

	switch runtime.GOOS {
	case "windows":
		candidates := []string{
			filepath.Join(os.Getenv("ProgramFiles(x86)"), "Microsoft", "Edge", "Application", "msedge.exe"),
			filepath.Join(os.Getenv("ProgramFiles"), "Microsoft", "Edge", "Application", "msedge.exe"),
			filepath.Join(os.Getenv("ProgramFiles"), "Google", "Chrome", "Application", "chrome.exe"),
			filepath.Join(os.Getenv("ProgramFiles(x86)"), "Google", "Chrome", "Application", "chrome.exe"),
			filepath.Join(os.Getenv("LocalAppData"), "Google", "Chrome", "Application", "chrome.exe"),
			filepath.Join(os.Getenv("ProgramFiles"), "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
			filepath.Join(os.Getenv("LocalAppData"), "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
		}
		for _, path := range candidates {
			if path != "" {
				if _, err := os.Stat(path); err == nil {
					addPath(path)
				}
			}
		}
		for _, bin := range []string{"msedge", "chrome", "brave"} {
			if p, err := exec.LookPath(bin); err == nil {
				addPath(p)
			}
		}

	case "darwin":
		candidates := []string{
			"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
			"/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
			"/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
			"/Applications/Chromium.app/Contents/MacOS/Chromium",
		}
		for _, path := range candidates {
			if _, err := os.Stat(path); err == nil {
				addPath(path)
			}
		}

	default:
		for _, bin := range []string{
			"google-chrome",
			"google-chrome-stable",
			"chromium",
			"chromium-browser",
			"brave",
			"brave-browser",
			"microsoft-edge",
			"microsoft-edge-stable",
			"vivaldi",
			"vivaldi-stable",
			"ungoogled-chromium",
		} {
			if p, err := exec.LookPath(bin); err == nil {
				addPath(p)
			}
		}
	}
	return found
}

func launchChromiumRuntime(ctx context.Context, runtimeBin, url string, debug bool, session *clientSession) error {
	profileDir, err := os.MkdirTemp("", "o3r-window-*")
	if err != nil {
		return fmt.Errorf("erro ao criar perfil temporário da janela: %w", err)
	}
	defer os.RemoveAll(profileDir)

	args := []string{
		fmt.Sprintf("--app=%s", url),
		fmt.Sprintf("--user-data-dir=%s", profileDir),
		"--window-size=1280,820",
		"--class=o3r",
		"--no-first-run",
		"--no-default-browser-check",
		"--no-service-autorun",
		"--disable-background-mode",
		"--disable-extensions",
		"--disable-sync",
		"--disable-background-networking",
		"--autoplay-policy=no-user-gesture-required",
	}
	if runtime.GOOS == "linux" {
		args = append(args, "--ozone-platform-hint=auto")
	}
	if debug {
		args = append(args, "--auto-open-devtools-for-tabs")
	}

	cmd := exec.Command(runtimeBin, args...)
	outputBuf := &tailBuffer{max: 8192}
	if debug {
		cmd.Stdout = os.Stdout
		cmd.Stderr = io.MultiWriter(os.Stderr, outputBuf)
	} else {
		cmd.Stdout = outputBuf
		cmd.Stderr = outputBuf
	}

	start := time.Now()
	if err := cmd.Start(); err != nil {
		return fmt.Errorf("erro ao iniciar %s: %w", runtimeBin, err)
	}

	if err := cmd.Wait(); err != nil {
		details := outputBuf.String()
		if details != "" {
			return fmt.Errorf("falha ao executar %s (%w):\n%s", runtimeBin, err, details)
		}
		return fmt.Errorf("falha ao executar %s (%w; execute com -debug para mais detalhes)", runtimeBin, err)
	}

	// No Windows (especialmente na 1ª execução pós-instalação com Edge Startup Boost / Defender),
	// o msedge.exe inicial delega a janela para outro processo e encerra imediatamente com exit 0.
	// Se encerrarmos o servidor HTTP agora, o Edge abre e mostra "Não é possível acessar 127.0.0.1".
	// Mantemos o servidor vivo acompanhando o heartbeat (/__o3r_ping e /__o3r_bye) até a janela fechar.
	if session != nil && time.Since(start) < 4*time.Second {
		log.Printf("Navegador delegou a janela para processo em segundo plano; mantendo servidor ativo até a janela ser fechada...")
		session.WaitUntilClosed(ctx, handoffInitialConnectTimeout, handoffIdleTimeout)
	}

	return nil
}

func runDesktopWindow(ctx context.Context, url string, debug bool, session *clientSession) error {
	if runtime.GOOS == "linux" && os.Getenv("DISPLAY") == "" && os.Getenv("WAYLAND_DISPLAY") == "" {
		return fmt.Errorf("nenhuma sessão gráfica detectada (DISPLAY e WAYLAND_DISPLAY vazios); execute em uma sessão X11/Wayland ou use -server")
	}

	runtimes := findAppRuntimes()
	var runtimeErrs []string

	for _, runtimeBin := range runtimes {
		start := time.Now()
		err := launchChromiumRuntime(ctx, runtimeBin, url, debug, session)
		if err == nil {
			return nil
		}
		runtimeErrs = append(runtimeErrs, err.Error())
		if time.Since(start) >= 5*time.Second {
			return fmt.Errorf("%s", strings.Join(runtimeErrs, "\n"))
		}
		log.Printf("Aviso: %v", err)
	}

	if len(runtimeErrs) > 0 {
		log.Printf("Tentando abrir no navegador padrão do sistema como fallback...")
	}

	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	case "darwin":
		cmd = exec.Command("open", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}

	fallbackBuf := &tailBuffer{max: 4096}
	if debug {
		cmd.Stdout = os.Stdout
		cmd.Stderr = io.MultiWriter(os.Stderr, fallbackBuf)
	} else {
		cmd.Stdout = fallbackBuf
		cmd.Stderr = fallbackBuf
	}

	if err := cmd.Start(); err != nil {
		if len(runtimeErrs) > 0 {
			return fmt.Errorf("não foi possível abrir a janela do jogo.\nTentativas:\n- %s\n- fallback (%s): %w", strings.Join(runtimeErrs, "\n- "), cmd.Path, err)
		}
		return fmt.Errorf("não foi possível abrir a janela do jogo (%s: %w)", cmd.Path, err)
	}

	done := make(chan error, 1)
	go func() {
		done <- cmd.Wait()
	}()

	select {
	case err := <-done:
		if err != nil {
			details := fallbackBuf.String()
			msg := fmt.Sprintf("fallback (%s) falhou (%v)", cmd.Path, err)
			if details != "" {
				msg = fmt.Sprintf("%s:\n%s", msg, details)
			}
			if len(runtimeErrs) > 0 {
				return fmt.Errorf("não foi possível abrir a janela do jogo.\nTentativas:\n- %s\n- %s", strings.Join(runtimeErrs, "\n- "), msg)
			}
			return fmt.Errorf("não foi possível abrir a janela do jogo: %s", msg)
		}
	case <-time.After(1500 * time.Millisecond):
		// Comando de fallback permaneceu rodando em primeiro plano
	}

	fmt.Printf("Aberto no navegador padrão (%s). Pressione Ctrl+C para encerrar.\n", url)
	if session != nil {
		session.WaitUntilClosed(ctx, handoffInitialConnectTimeout, handoffIdleTimeout)
		return nil
	}
	<-ctx.Done()
	return nil
}
