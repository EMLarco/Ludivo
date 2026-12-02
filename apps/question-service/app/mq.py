"""RabbitMQ: publica trabajos `ai.generate` (confirm channel) y los consume en un hilo worker.

El contexto de traza viaja en los headers AMQP: Jaeger une la petición HTTP con el trabajo del worker.
"""
import json
import logging
import os
import threading
import time
from collections.abc import Callable

import pika
from opentelemetry import propagate, trace

log = logging.getLogger(__name__)
tracer = trace.get_tracer(__name__)

EXCHANGE = "ai.events"
ROUTING_KEY = "ai.generate"
QUEUE = "ai.generate"  # declarada en infra/rabbitmq/definitions.json con DLX -> ai.generate.dlq


def _params() -> pika.URLParameters:
    return pika.URLParameters(os.environ["RABBITMQ_URL"])


def publish_generate(job: dict) -> None:
    """Lanza si el broker no confirma (NackError) o si no hay cola enlazada (UnroutableError)."""
    headers: dict[str, str] = {}
    propagate.inject(headers)
    # shortcut: una conexión por publicación (pocas por minuto); usar un pool si sube el volumen.
    conn = pika.BlockingConnection(_params())
    try:
        ch = conn.channel()
        ch.confirm_delivery()
        ch.basic_publish(
            EXCHANGE,
            ROUTING_KEY,
            json.dumps(job).encode(),
            pika.BasicProperties(content_type="application/json", delivery_mode=2, headers=headers),
            mandatory=True,
        )
    finally:
        conn.close()


MAX_RETRIES = 3


def _backoff(attempt: int) -> None:
    # shortcut: espera bloqueante en el hilo worker (prefetch=1); con más volumen usar una cola de espera con TTL.
    time.sleep(min(2**attempt, 8))


def handle_delivery(ch, method, props, body: bytes, handler: Callable[[dict], None]) -> None:
    """ack si el handler va bien; si falla, reencola con x-retries+1; tras MAX_RETRIES, nack -> DLQ."""
    headers = props.headers or {}
    with tracer.start_as_current_span("ai.generate process", context=propagate.extract(headers),
                                      kind=trace.SpanKind.CONSUMER):
        try:
            handler(json.loads(body))
            ch.basic_ack(method.delivery_tag)
            return
        except Exception:
            log.exception("ai.generate falló (intento %s)", headers.get("x-retries", 0))
        retries = int(headers.get("x-retries", 0))
        if retries >= MAX_RETRIES:
            ch.basic_nack(method.delivery_tag, requeue=False)  # DLX -> ai.generate.dlq
            return
        _backoff(retries)
        ch.basic_publish("", QUEUE, body, pika.BasicProperties(
            content_type="application/json", delivery_mode=2, headers={**headers, "x-retries": retries + 1}))
        ch.basic_ack(method.delivery_tag)


def start_worker(handler: Callable[[dict], None]) -> threading.Thread:
    def run():
        while True:  # reconecta si RabbitMQ se reinicia
            try:
                conn = pika.BlockingConnection(_params())
                ch = conn.channel()
                ch.confirm_delivery()  # el reencolado de reintentos también va confirmado
                ch.basic_qos(prefetch_count=1)
                ch.basic_consume(QUEUE, lambda c, m, p, b: handle_delivery(c, m, p, b, handler))
                log.info("worker ai.generate escuchando")
                ch.start_consuming()
            except Exception as e:
                log.warning("worker ai.generate desconectado (%s); reintento en 5 s", e)
                time.sleep(5)

    t = threading.Thread(target=run, name="ai-worker", daemon=True)
    t.start()
    return t
