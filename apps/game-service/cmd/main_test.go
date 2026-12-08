package main

import (
	"io"
	"net/http/httptest"
	"strings"
	"testing"

	authv1 "github.com/EMLarco/Ludivo/apps/game-service/gen/auth/v1"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/game"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/testkit"
	"google.golang.org/protobuf/proto"
)

func svc(t *testing.T) *game.Service {
	s, _ := testkit.Service(t)
	return s
}

func TestHealth(t *testing.T) {
	resp, err := newApp(svc(t)).Test(httptest.NewRequest("GET", "/health", nil))
	if err != nil || resp.StatusCode != 200 {
		t.Fatalf("GET /health: status=%v err=%v", resp.StatusCode, err)
	}
	body, _ := io.ReadAll(resp.Body)
	if !strings.Contains(string(body), `"status":"ok"`) {
		t.Fatalf("body inesperado: %s", body)
	}
}

func TestMetrics(t *testing.T) {
	resp, err := newApp(svc(t)).Test(httptest.NewRequest("GET", "/metrics", nil))
	if err != nil || resp.StatusCode != 200 {
		t.Fatalf("GET /metrics: status=%v err=%v", resp.StatusCode, err)
	}
}

func TestHealthDegradedWithoutRedis(t *testing.T) {
	s, _, mr := testkit.ServiceWithRedis(t)
	mr.Close()
	resp, err := newApp(s).Test(httptest.NewRequest("GET", "/health", nil))
	if err != nil || resp.StatusCode != 200 {
		t.Fatalf("GET /health: status=%v err=%v", resp.StatusCode, err)
	}
	body, _ := io.ReadAll(resp.Body)
	if !strings.Contains(string(body), `"status":"degraded"`) || !strings.Contains(string(body), `"redis":"down"`) {
		t.Fatalf("body: %s", body)
	}
}

// El game-service es cliente de AuthService (Día 17): los stubs deben compilar y serializar.
func TestGeneratedStubs(t *testing.T) {
	var _ = authv1.NewAuthServiceClient
	in := &authv1.ValidateTokenRequest{}
	b, err := proto.Marshal(in)
	if err != nil {
		t.Fatal(err)
	}
	if err := proto.Unmarshal(b, &authv1.ValidateTokenRequest{}); err != nil {
		t.Fatal(err)
	}
}
