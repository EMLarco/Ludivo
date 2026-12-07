import pytest

from app import ai
from app.breaker import CLOSED, HALF_OPEN, OPEN, CircuitBreaker, CircuitOpen


class Clock:
    t = 0.0

    def __call__(self):
        return self.t


def boom():
    raise RuntimeError("caído")


def test_opens_after_threshold_and_recovers_after_cooldown():
    clock = Clock()
    cb = CircuitBreaker("t", threshold=2, cooldown=10, clock=clock)
    for _ in range(2):
        with pytest.raises(RuntimeError):
            cb.call(boom)
    assert cb.state == OPEN
    with pytest.raises(CircuitOpen):  # ni siquiera llama
        cb.call(lambda: pytest.fail("no debería llamarse"))
    clock.t = 11
    with pytest.raises(RuntimeError):  # la prueba en HALF_OPEN falla -> vuelve a OPEN
        cb.call(boom)
    assert cb.state == OPEN
    clock.t = 22
    assert cb.call(lambda: "ok") == "ok"
    assert cb.state == CLOSED and cb.failures == 0


def test_success_resets_failure_count():
    cb = CircuitBreaker("t2", threshold=2)
    with pytest.raises(RuntimeError):
        cb.call(boom)
    cb.call(lambda: None)
    with pytest.raises(RuntimeError):
        cb.call(boom)
    assert cb.state == CLOSED


def test_generate_skips_openai_while_open(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-" + "x" * 40)
    monkeypatch.setattr(ai, "breaker", CircuitBreaker("openai-test", threshold=1, cooldown=60))
    calls = []

    def fail(*a, **k):
        calls.append(1)
        raise RuntimeError("timeout")

    monkeypatch.setattr(ai.httpx, "post", fail)
    assert ai.generate("Volcanes", 3, "easy")[1] == "fallback"
    assert ai.generate("Volcanes", 3, "easy")[1] == "fallback"
    assert len(calls) == 1  # la segunda no llegó a OpenAI
    assert ai.breaker.state in (OPEN, HALF_OPEN)
