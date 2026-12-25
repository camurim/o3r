package main

import (
	"context"
	"io/fs"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestListenWithFallback(t *testing.T) {
	ln1, port1, err := listenWithFallback(0, 1)
	if err != nil {
		t.Fatalf("listenWithFallback(0) falhou: %v", err)
	}
	defer ln1.Close()

	// Solicita a mesma porta ocupada e valida fallback automático
	ln2, port2, err := listenWithFallback(port1, 10)
	if err != nil {
		t.Fatalf("listenWithFallback(%d) falhou: %v", port1, err)
	}
	defer ln2.Close()

	if port2 == port1 {
		t.Fatalf("esperava porta alternativa diferente de %d", port1)
	}
}

func TestEmbeddedDistIndex(t *testing.T) {
	distFS, err := fs.Sub(embeddedDist, "dist")
	if err != nil {
		t.Fatalf("erro ao acessar dist embutido: %v", err)
	}

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	rec := httptest.NewRecorder()
	newAppHandler(distFS).ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("esperava status 200, obteve %d", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), "O3R") {
		t.Fatalf("esperava conteúdo HTML do O3R em /")
	}
}

func TestWaitForServerReadySuccess(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()

	err := waitForServerReady(
		context.Background(),
		srv.URL,
		3*time.Second,
		50*time.Millisecond,
		20*time.Millisecond,
		nil,
	)
	if err != nil {
		t.Fatalf("esperava sucesso no health-check, mas falhou: %v", err)
	}
}

func TestWaitForServerReadyTimeout(t *testing.T) {
	// Abre e fecha imediatamente uma porta livre para garantir recusa de conexão
	ln, port, err := listenWithFallback(0, 1)
	if err != nil {
		t.Fatalf("erro ao reservar porta para teste: %v", err)
	}
	_ = ln.Close()

	unusedURL := "http://127.0.0.1:" + strings.TrimPrefix(ln.Addr().String(), "127.0.0.1:")
	_ = port

	err = waitForServerReady(
		context.Background(),
		unusedURL,
		350*time.Millisecond,
		50*time.Millisecond,
		0,
		nil,
	)
	if err == nil {
		t.Fatalf("esperava erro de timeout para porta fechada %s", unusedURL)
	}
}

func TestClientSessionHeartbeatAndBye(t *testing.T) {
	distFS, err := fs.Sub(embeddedDist, "dist")
	if err != nil {
		t.Fatalf("erro ao acessar dist embutido: %v", err)
	}

	session := newClientSession()
	handler := newAppHandler(distFS, session)

	// Health-check interno não deve marcar cliente ativo
	hcReq := httptest.NewRequest(http.MethodHead, "/", nil)
	hcReq.Header.Set("X-O3R-Healthcheck", "1")
	handler.ServeHTTP(httptest.NewRecorder(), hcReq)
	if session.connected.Load() {
		t.Fatalf("health-check interno não deveria marcar sessão como conectada")
	}

	// Ping real da janela marca cliente conectado
	pingReq := httptest.NewRequest(http.MethodGet, "/__o3r_ping", nil)
	pingRec := httptest.NewRecorder()
	handler.ServeHTTP(pingRec, pingReq)
	if pingRec.Code != http.StatusNoContent {
		t.Fatalf("esperava 204 em /__o3r_ping, obteve %d", pingRec.Code)
	}
	if !session.connected.Load() {
		t.Fatalf("esperava sessão conectada após /__o3r_ping")
	}

	// /__o3r_bye deve encerrar WaitUntilClosed rapidamente
	done := make(chan struct{})
	go func() {
		session.WaitUntilClosed(context.Background(), 5*time.Second, 5*time.Second)
		close(done)
	}()

	byeReq := httptest.NewRequest(http.MethodPost, "/__o3r_bye", nil)
	handler.ServeHTTP(httptest.NewRecorder(), byeReq)

	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatalf("WaitUntilClosed não encerrou após /__o3r_bye")
	}
}
