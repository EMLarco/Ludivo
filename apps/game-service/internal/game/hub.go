package game

import (
	"context"
	"encoding/json"
	"log"
	"sync"

	"github.com/redis/go-redis/v9"
)

// Event es lo que viaja por WebSocket: {"type": "...", "payload": {...}}.
type Event struct {
	Type    string `json:"type"`
	Payload any    `json:"payload"`
}

// Client es una conexión WS local. El handler WS escribe en el socket lo que sale de Messages().
type Client struct {
	SessionID, PlayerID, Role string
	send                      chan []byte
	closed                    bool // protegido por Hub.mu
}

func NewClient(sessionID, playerID, role string) *Client {
	return &Client{SessionID: sessionID, PlayerID: playerID, Role: role, send: make(chan []byte, 64)}
}

func (c *Client) Messages() <-chan []byte { return c.send }

// close se llama siempre con Hub.mu tomado; tras cerrar, deliver ignora al cliente.
func (c *Client) close() {
	if !c.closed {
		c.closed = true
		close(c.send)
	}
}

// Hub = adaptador Redis Pub/Sub: Broadcast publica en Redis y cada instancia reparte a sus
// clientes locales. Con N instancias de game-service todos los jugadores reciben el evento.
type Hub struct {
	rdb   *redis.Client
	mu    sync.Mutex
	rooms map[string]*room
}

type room struct {
	clients map[*Client]struct{}
	pubsub  *redis.PubSub
}

func NewHub(rdb *redis.Client) *Hub { return &Hub{rdb: rdb, rooms: map[string]*room{}} }

func channel(sessionID string) string { return "game:" + sessionID + ":events" }

func (h *Hub) Broadcast(ctx context.Context, sessionID string, ev Event) error {
	b, err := json.Marshal(ev)
	if err != nil {
		return err
	}
	if err := h.rdb.Publish(ctx, channel(sessionID), b).Err(); err != nil {
		// Modo degradado: sin Redis Pub/Sub, al menos los clientes de esta instancia reciben el evento.
		h.mu.Lock()
		if r := h.rooms[sessionID]; r != nil {
			for c := range r.clients {
				h.deliver(c, b)
			}
		}
		h.mu.Unlock()
		return err
	}
	return nil
}

// Send envía solo a un cliente (p. ej. el resultado de su respuesta).
func (h *Hub) Send(c *Client, ev Event) {
	b, _ := json.Marshal(ev)
	h.mu.Lock()
	defer h.mu.Unlock()
	h.deliver(c, b)
}

func (h *Hub) Add(ctx context.Context, c *Client) error {
	h.mu.Lock()
	defer h.mu.Unlock()
	r := h.rooms[c.SessionID]
	if r == nil {
		ps := h.rdb.Subscribe(ctx, channel(c.SessionID))
		if _, err := ps.Receive(ctx); err != nil { // espera la confirmación: no se pierden eventos
			_ = ps.Close()
			return err
		}
		r = &room{clients: map[*Client]struct{}{}, pubsub: ps}
		h.rooms[c.SessionID] = r
		go h.pump(c.SessionID, r)
	}
	r.clients[c] = struct{}{}
	return nil
}

func (h *Hub) Remove(c *Client) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if r := h.rooms[c.SessionID]; r != nil {
		delete(r.clients, c)
		if len(r.clients) == 0 {
			_ = r.pubsub.Close() // termina pump
			delete(h.rooms, c.SessionID)
		}
	}
	c.close()
}

func (h *Hub) pump(sessionID string, r *room) {
	for msg := range r.pubsub.Channel() {
		h.mu.Lock()
		for c := range r.clients {
			h.deliver(c, []byte(msg.Payload))
		}
		h.mu.Unlock()
	}
}

// deliver no bloquea: un cliente que no consume (buffer lleno) se desconecta en vez de frenar la sala.
func (h *Hub) deliver(c *Client, b []byte) {
	if c.closed {
		return
	}
	select {
	case c.send <- b:
	default:
		log.Printf("ws: cliente lento %s desconectado", c.PlayerID)
		if r := h.rooms[c.SessionID]; r != nil {
			delete(r.clients, c)
		}
		c.close()
	}
}
