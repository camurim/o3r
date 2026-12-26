package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io/fs"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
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

	unusedURL := fmt.Sprintf("http://127.0.0.1:%d", port)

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

func TestLanApiAndWebSocketRelay(t *testing.T) {
	distFS, err := fs.Sub(embeddedDist, "dist")
	if err != nil {
		t.Fatalf("erro ao acessar dist embutido: %v", err)
	}

	info := serverInfo{
		IP:    "192.168.1.50",
		Port:  8090,
		URL:   "http://192.168.1.50:8090",
		WsURL: "ws://192.168.1.50:8090/ws",
	}
	ts := httptest.NewServer(newAppHandlerWithInfo(distFS, info))
	defer ts.Close()

	// 1. Verifica /api/info
	resp, err := http.Get(ts.URL + "/api/info")
	if err != nil {
		t.Fatalf("GET /api/info falhou: %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("esperava 200 em /api/info, obteve %d", resp.StatusCode)
	}
	var got serverInfo
	if err := json.NewDecoder(resp.Body).Decode(&got); err != nil {
		t.Fatalf("JSON inválido em /api/info: %v", err)
	}
	if got.URL != info.URL || got.IP != info.IP {
		t.Fatalf("serverInfo inesperado: %+v", got)
	}

	// 2. Verifica WebSocket Host + Client e repasse de mensagens
	wsBase := "ws" + strings.TrimPrefix(ts.URL, "http") + "/ws"
	hostConn, _, err := websocket.DefaultDialer.Dial(wsBase+"?role=host", nil)
	if err != nil {
		t.Fatalf("dial host falhou: %v", err)
	}
	defer hostConn.Close()

	var msg map[string]any
	if err := hostConn.ReadJSON(&msg); err != nil || msg["type"] != "room_created" {
		t.Fatalf("esperava room_created para host, obteve %v (err=%v)", msg, err)
	}

	clientConn, _, err := websocket.DefaultDialer.Dial(wsBase+"?role=client", nil)
	if err != nil {
		t.Fatalf("dial client falhou: %v", err)
	}
	defer clientConn.Close()

	if err := hostConn.ReadJSON(&msg); err != nil || msg["type"] != "peer_joined" {
		t.Fatalf("esperava peer_joined no host, obteve %v (err=%v)", msg, err)
	}
	if err := clientConn.ReadJSON(&msg); err != nil || msg["type"] != "peer_joined" {
		t.Fatalf("esperava peer_joined no client, obteve %v (err=%v)", msg, err)
	}

	// Client envia input -> Host recebe
	if err := clientConn.WriteJSON(map[string]any{"type": "client_input", "accelerate": true}); err != nil {
		t.Fatalf("client write falhou: %v", err)
	}
	if err := hostConn.ReadJSON(&msg); err != nil || msg["type"] != "client_input" || msg["accelerate"] != true {
		t.Fatalf("host não recebeu client_input esperado: %v (err=%v)", msg, err)
	}
}
