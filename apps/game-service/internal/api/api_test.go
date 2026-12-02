package api_test

import (
	"encoding/json"
	"io"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/EMLarco/Ludivo/apps/game-service/internal/api"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/testkit"
	"github.com/gofiber/fiber/v2"
)

func newApp(t *testing.T) *fiber.App {
	svc, _ := testkit.Service(t)
	app := fiber.New()
	api.Register(app, svc)
	return app
}

func do(t *testing.T, app *fiber.App, method, path, token, body string) (int, map[string]any) {
	t.Helper()
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	res, err := app.Test(req)
	if err != nil {
		t.Fatal(err)
	}
	raw, _ := io.ReadAll(res.Body)
	var out map[string]any
	_ = json.Unmarshal(raw, &out)
	return res.StatusCode, out
}

func TestPreviewAndJoin(t *testing.T) {
	app := newApp(t)

	code, prev := do(t, app, "GET", "/api/game/preview/abc234", "", "")
	if code != 200 || prev["sessionId"] != testkit.SessionID || prev["status"] != "LOBBY" || prev["playerCount"] != 0.0 {
		t.Fatalf("preview: %d %v", code, prev)
	}
	if code, _ := do(t, app, "GET", "/api/game/preview/NOPE00", "", ""); code != 404 {
		t.Fatalf("código inválido: %d", code)
	}

	// estudiante: profile-service caído -> avatar por defecto, pero se une
	code, joined := do(t, app, "POST", "/api/game/join", "ana", `{"joinCode":"ABC234"}`)
	if code != 200 || joined["player"].(map[string]any)["displayName"] != "Ana" {
		t.Fatalf("join student: %d %v", code, joined)
	}
	// invitado con avatar elegido
	code, joined = do(t, app, "POST", "/api/game/join", "beto", `{"joinCode":"ABC234","avatar":{"color":"#f00","hat":"cap"}}`)
	player := joined["player"].(map[string]any)
	if code != 200 || player["role"] != "GUEST" || player["avatar"].(map[string]any)["hat"] != "cap" {
		t.Fatalf("join guest: %d %v", code, joined)
	}
	// reconexión idempotente
	if code, _ := do(t, app, "POST", "/api/game/join", "ana", `{"joinCode":"ABC234"}`); code != 200 {
		t.Fatalf("rejoin: %d", code)
	}

	code, lobby := do(t, app, "GET", "/api/game/sessions/"+testkit.SessionID+"/lobby", "", "")
	players := lobby["players"].([]any)
	if code != 200 || len(players) != 2 || players[0].(map[string]any)["displayName"] != "Ana" {
		t.Fatalf("lobby: %d %v", code, lobby)
	}
}

func TestJoinErrors(t *testing.T) {
	app := newApp(t)
	cases := []struct {
		name, token, body string
		want              int
	}{
		{"sin token", "", `{"joinCode":"ABC234"}`, 401},
		{"token inválido", "basura", `{"joinCode":"ABC234"}`, 401},
		{"docente no juega", "teacher", `{"joinCode":"ABC234"}`, 403},
		{"sin código", "ana", `{}`, 400},
		{"código desconocido", "ana", `{"joinCode":"ZZZZZZ"}`, 404},
	}
	for _, c := range cases {
		if code, body := do(t, app, "POST", "/api/game/join", c.token, c.body); code != c.want {
			t.Errorf("%s: %d, quiero %d (%v)", c.name, code, c.want, body)
		}
	}
	if code, _ := do(t, app, "GET", "/api/game/sessions/no-existe/lobby", "", ""); code != 404 {
		t.Errorf("lobby inexistente: %d", code)
	}
}

func TestSelectGameAndPodium(t *testing.T) {
	app := newApp(t)
	sid := testkit.SessionID
	do(t, app, "POST", "/api/game/join", "ana", `{"joinCode":"ABC234"}`)

	if code, _ := do(t, app, "GET", "/api/game/sessions/"+sid+"/podium", "", ""); code != 404 {
		t.Fatalf("podio antes de terminar: %d", code)
	}
	cases := []struct {
		token, body string
		want        int
	}{
		{"ana", `{"gameType":"SANDBOX"}`, 403},     // solo el docente
		{"teacher", `{}`, 400},                     // falta gameType
		{"teacher", `{"gameType":"NOPE"}`, 422},    // no registrado
		{"teacher", `{"gameType":"SANDBOX"}`, 202}, // arranca
		{"teacher", `{"gameType":"SANDBOX"}`, 409}, // ya empezó
	}
	for _, c := range cases {
		if code, body := do(t, app, "POST", "/api/game/sessions/"+sid+"/select-game", c.token, c.body); code != c.want {
			t.Errorf("select-game %s %s: %d, quiero %d (%v)", c.token, c.body, code, c.want, body)
		}
	}
	if code, body := do(t, app, "GET", "/api/game/games", "", ""); code != 200 || body["games"].([]any)[0] != "SANDBOX" {
		t.Fatalf("games: %d %v", code, body)
	}
}
