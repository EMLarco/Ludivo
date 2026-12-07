"""Generación de preguntas: OpenAI si hay API key, si no (o si falla) un banco de plantillas."""
import json
import logging
import os

import httpx
from pydantic import BaseModel, Field, model_validator

from app.breaker import CircuitBreaker, CircuitOpen

log = logging.getLogger(__name__)


class QuestionDraft(BaseModel):
    text: str = Field(min_length=5, max_length=500)
    options: list[str] = Field(min_length=2, max_length=4)
    correctIndex: int = Field(ge=0)

    @model_validator(mode="after")
    def _index_in_range(self):
        if self.correctIndex >= len(self.options):
            raise ValueError("correctIndex fuera de rango")
        return self


# Si OpenAI falla 3 veces seguidas, 60 s sin llamarla: las sesiones salen al instante con el fallback
# en vez de esperar 30 s de timeout cada una.
breaker = CircuitBreaker("openai", threshold=int(os.getenv("AI_BREAKER_THRESHOLD", "3")),
                         cooldown=float(os.getenv("AI_BREAKER_COOLDOWN_SECONDS", "60")))


class _AIResponse(BaseModel):
    questions: list[QuestionDraft]


def generate(topic: str, count: int, difficulty: str) -> tuple[list[QuestionDraft], str]:
    """Devuelve (preguntas, origen). Nunca lanza: cualquier fallo de la IA cae al fallback."""
    key = os.getenv("OPENAI_API_KEY", "")
    if key.startswith("sk-") and len(key) > 20:
        try:
            return breaker.call(_openai, key, topic, count, difficulty), "openai"
        except CircuitOpen:
            log.info("circuito de OpenAI abierto: uso fallback sin llamar")
        except Exception as e:  # red, cuota, JSON inválido, validación...
            log.warning("OpenAI falló, uso fallback: %s", e)
    return fallback(topic, count), "fallback"


def _openai(key: str, topic: str, count: int, difficulty: str) -> list[QuestionDraft]:
    prompt = (
        f"Genera {count} preguntas de opción múltiple en español sobre '{topic}', dificultad {difficulty}. "
        'Responde SOLO JSON: {"questions":[{"text":"...","options":["a","b","c","d"],"correctIndex":0}]}. '
        "Exactamente 4 opciones por pregunta y una sola correcta."
    )
    r = httpx.post(
        "https://api.openai.com/v1/chat/completions",
        headers={"Authorization": f"Bearer {key}"},
        json={
            "model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
            "response_format": {"type": "json_object"},
            "messages": [{"role": "user", "content": prompt}],
        },
        timeout=30,
    )
    r.raise_for_status()
    content = r.json()["choices"][0]["message"]["content"]
    questions = _AIResponse.model_validate(json.loads(content)).questions
    if len(questions) < count:
        raise ValueError(f"la IA devolvió {len(questions)} de {count} preguntas")
    return questions[:count]


_TEMPLATES = [
    ("¿Cuál es el tema central de esta sesión?", ["{topic}", "Álgebra lineal", "Botánica", "Programación"], 0),
    ("Verdadero o falso: para estudiar {topic} conviene contrastar varias fuentes.", ["Falso", "Verdadero"], 1),
    ("¿Qué estrategia ayuda MÁS a recordar lo aprendido sobre {topic}?",
     ["Releer sin pausa", "Memorizar sin entender", "Explicarlo con tus palabras", "Estudiar solo la noche antes"], 2),
    ("Verdadero o falso: {topic} no tiene relación con ningún otro tema.", ["Verdadero", "Falso"], 1),
    ("¿Qué pregunta te ayuda a analizar mejor {topic}?",
     ["¿Por qué ocurrió y qué consecuencias tuvo?", "¿De qué color es la portada?", "¿Cuántas páginas tiene?",
      "¿Quién lo copió primero?"], 0),
]


def fallback(topic: str, count: int) -> list[QuestionDraft]:
    """Preguntas genéricas editables por el docente: la demo funciona sin OpenAI."""
    out = []
    for i in range(count):
        text, options, correct = _TEMPLATES[i % len(_TEMPLATES)]
        suffix = f" (#{i + 1})" if i >= len(_TEMPLATES) else ""
        out.append(QuestionDraft(
            text=text.format(topic=topic) + suffix,
            options=[o.format(topic=topic) for o in options],
            correctIndex=correct,
        ))
    return out
