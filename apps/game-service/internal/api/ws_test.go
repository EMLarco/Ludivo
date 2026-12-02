package api_test

import (
	"encoding/json"
	"net"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/EMLarco/Ludivo/apps/game-service/internal/api"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/testkit"
	"github.com/fasthttp/websocket"
	"github.com/gofiber/fiber/v2"
)

// serve levanta la app en un puerto real (el upgrade WS no funciona con app.Test).
func serve(t *testing.T) (*fiber.App, string) {
	svc, _ := testkit.Service(t)
	app := fiber.New(fiber.Config{DisableStartupMessage: true})
	api.Register(app, svc)
	api.RegisterWS(app, svc)
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	go func() { _ = app.Listener(ln) }()
	t.Cleanup(func() { _ = app.Shutdown() })
	return app, ln.Addr().String()
}

func join(t *testing.T, addr, token string) {
	t.Helper()
	req, _ := http.NewRequest("POST", "http://"+addr+"/api/game/join", strings.NewReader(`{"joinCode":"ABC234"}`))
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json")
	res, err := http.DefaultClient.Do(req)
	if err != nil || res.StatusCode != 200 {
		t.Fatalf("join %s: %v %v", token, res.StatusCode, err)
	}
}

func dial(t *testing.T, addr, token string) (*websocket.Conn, *http.Response, error) {
	return websocket.DefaultDialer.Dial("ws://"+addr+"/game/ws?sessionId="+testkit.SessionID+"&token="+token, nil)
}

func next(t *testing.T, conn *websocket.Conn) map[string]any {
	t.Helper()
	_ = conn.SetReadDeadline(time.Now().Add(500 * time.Millisecond)) // DoD: <500 ms
	var ev map[string]any
	if err := conn.ReadJSON(&ev); err != nil {
		t.Fatalf("leyendo evento: %v", err)
	}
	return ev
}

func TestLobbyLiveOverWebSocket(t *testing.T) {
	_, addr := serve(t)
	join(t, addr, "ana")

	ana, _, err := dial(t, addr, "ana")
	if err != nil {
		t.Fatal(err)
	}
	defer ana.Close()
	teacher, _, err := dial(t, addr, "teacher")
	if err != nil {
		t.Fatal(err)
	}
	defer teacher.Close()

	if ev := next(t, ana); ev["type"] != "lobby.state" || len(ev["payload"].(map[string]any)["players"].([]any)) != 1 {
		t.Fatalf("snapshot inicial: %v", ev)
	}
	next(t, teacher) // su snapshot

	join(t, addr, "beto") // otra "pestaña" se une
	for _, c := range []*websocket.Conn{ana, teacher} {
		ev := next(t, c)
		b, _ := json.Marshal(ev)
		if ev["type"] != "lobby.player.joined" || !strings.Contains(string(b), `"displayName":"Beto"`) {
			t.Fatalf("esperaba lobby.player.joined de Beto: %s", b)
		}
	}
}

func TestWebSocketRejectsStrangers(t *testing.T) {
	_, addr := serve(t)
	join(t, addr, "ana")                                // la sala existe
	cases := map[string]int{"basura": 401, "beto": 403} // beto tiene token válido pero no hizo join
	for token, want := range cases {
		_, res, err := dial(t, addr, token)
		if err == nil || res == nil || res.StatusCode != want {
			t.Errorf("token %s: err=%v status=%v, quiero %d", token, err, res, want)
		}
	}
}
