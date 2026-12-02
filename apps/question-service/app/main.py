import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Response
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest

from app import grpc_server, mq, sessions
from app.db import Base, engine
from app.telemetry.otel import setup_tracing

SERVICE = os.getenv("OTEL_SERVICE_NAME", "question-service")
logging.basicConfig(level=logging.INFO)
logging.getLogger("pika").setLevel(logging.WARNING)


@asynccontextmanager
async def lifespan(_: FastAPI):
    # shortcut: create_all en vez de migraciones (Alembic) mientras el esquema sea solo aditivo.
    Base.metadata.create_all(engine)
    server, _ = grpc_server.serve()
    if os.getenv("RABBITMQ_URL"):  # en tests no hay broker
        mq.start_worker(sessions.process_generate)
    yield
    server.stop(grace=2)


app = FastAPI(title="question-service", lifespan=lifespan)
setup_tracing(app)
app.include_router(sessions.router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": SERVICE}


@app.get("/metrics")
def metrics() -> Response:
    return Response(generate_latest(), media_type=CONTENT_TYPE_LATEST)
