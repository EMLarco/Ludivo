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


def start_worker(handler: Callable[[dict], None]) -> threading.Thread:
    def on_message(ch, method, props, body):
        ctx = propagate.extract(props.headers or {})
        with tracer.start_as_current_span("ai.generate process", context=ctx, kind=trace.SpanKind.CONSUMER):
            try:
                handler(json.loads(body))
                ch.basic_ack(method.delivery_tag)
            except Exception:
                log.exception("ai.generate falló; mensaje a la DLQ")
                ch.basic_nack(method.delivery_tag, requeue=False)

    def run():
        while True:  # reconecta si RabbitMQ se reinicia
            try:
                conn = pika.BlockingConnection(_params())
                ch = conn.channel()
                ch.basic_qos(prefetch_count=1)
                ch.basic_consume(QUEUE, on_message)
                log.info("worker ai.generate escuchando")
                ch.start_consuming()
            except Exception as e:
                log.warning("worker ai.generate desconectado (%s); reintento en 5 s", e)
                time.sleep(5)

    t = threading.Thread(target=run, name="ai-worker", daemon=True)
    t.start()
    return t
