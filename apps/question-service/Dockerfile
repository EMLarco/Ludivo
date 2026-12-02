# Contexto de build: raíz del repo (ver docker-compose.yml)
FROM python:3.12-slim AS base
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app
COPY apps/question-service/pyproject.toml .
COPY apps/question-service/app app
RUN pip install .
COPY apps/question-service/generated generated

# Los tests corren en el build: si fallan, `docker compose build` falla.
FROM base AS test
COPY apps/question-service/tests tests
RUN pip install ".[test]" && pytest -q

FROM base AS runtime
# Fuerza que la etapa test se ejecute antes de producir la imagen final.
COPY --from=test /app/pyproject.toml /tmp/tested
ENV PORT=3002 PYTHONPATH=/app/generated
EXPOSE 3002
USER 1000
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT}"]
