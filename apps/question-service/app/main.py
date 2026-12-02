import os

from fastapi import FastAPI, Response
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest

from app.telemetry.otel import setup_tracing

SERVICE = os.getenv("OTEL_SERVICE_NAME", "question-service")

app = FastAPI(title="question-service")
setup_tracing(app)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": SERVICE}


@app.get("/metrics")
def metrics() -> Response:
    return Response(generate_latest(), media_type=CONTENT_TYPE_LATEST)
