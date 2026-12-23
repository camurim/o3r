package main

import (
	"io/fs"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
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
