"""OpenTelemetry -> Jaeger (OTLP/gRPC).

Endpoint y nombre salen de OTEL_EXPORTER_OTLP_ENDPOINT y OTEL_SERVICE_NAME.
"""
import os

from fastapi import FastAPI
from opentelemetry import trace
from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
from opentelemetry.instrumentation.grpc import GrpcInstrumentorClient, GrpcInstrumentorServer
from opentelemetry.instrumentation.sqlalchemy import SQLAlchemyInstrumentor
from opentelemetry.sdk.resources import Resource

from app.db import engine
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor


def setup_tracing(app: FastAPI) -> None:
    os.environ.setdefault("OTEL_SERVICE_NAME", "question-service")
    provider = TracerProvider(resource=Resource.create())
    # Sin endpoint (tests/local) no se exporta nada, pero la app se instrumenta igual.
    if os.getenv("OTEL_EXPORTER_OTLP_ENDPOINT"):
        provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter()))
    trace.set_tracer_provider(provider)
    FastAPIInstrumentor.instrument_app(app)
    # gRPC: propaga la traza a auth-service (cliente) y la recibe de game-service (servidor).
    GrpcInstrumentorClient().instrument()
    GrpcInstrumentorServer().instrument()
    SQLAlchemyInstrumentor().instrument(engine=engine)  # el engine ya existe: hay que pasarlo
