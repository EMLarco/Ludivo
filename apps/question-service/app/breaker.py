"""Circuit breaker mínimo: CLOSED -> (N fallos seguidos) -> OPEN -> (cooldown) -> HALF_OPEN -> 1 prueba."""
import threading
import time
from collections.abc import Callable

from prometheus_client import Gauge

CLOSED, OPEN, HALF_OPEN = "closed", "open", "half_open"
_STATE = Gauge("circuit_breaker_state", "0=closed 1=open 2=half_open", ["name"])


class CircuitOpen(Exception):
    pass


class CircuitBreaker:
    def __init__(self, name: str, threshold: int = 3, cooldown: float = 60, clock: Callable[[], float] = time.monotonic):
        self.name, self.threshold, self.cooldown, self.clock = name, threshold, cooldown, clock
        self._lock = threading.Lock()
        self.state, self.failures, self.opened_at = CLOSED, 0, 0.0
        self._set(CLOSED)

    def _set(self, state: str) -> None:
        self.state = state
        _STATE.labels(self.name).set({CLOSED: 0, OPEN: 1, HALF_OPEN: 2}[state])

    def call(self, fn: Callable, *args, **kwargs):
        with self._lock:
            if self.state == OPEN:
                if self.clock() - self.opened_at < self.cooldown:
                    raise CircuitOpen(f"{self.name}: circuito abierto")
                self._set(HALF_OPEN)  # deja pasar una llamada de prueba
        try:
            result = fn(*args, **kwargs)
        except Exception:
            with self._lock:
                self.failures += 1
                if self.state == HALF_OPEN or self.failures >= self.threshold:
                    self.opened_at = self.clock()
                    self._set(OPEN)
            raise
        with self._lock:
            self.failures = 0
            self._set(CLOSED)
        return result
