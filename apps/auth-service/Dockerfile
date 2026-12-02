# Contexto de build: raíz del repo (ver docker-compose.yml)
FROM gradle:8.10-jdk21 AS build
WORKDIR /app
COPY apps/auth-service/ .
# `gradle build` compila (incluidos los stubs gRPC) y corre los tests
RUN gradle build --no-daemon -q

FROM eclipse-temurin:21-jre-alpine AS runtime
WORKDIR /app
# OpenTelemetry vía Java agent: instrumenta Spring MVC/HTTP/gRPC/JDBC sin código.
ADD https://github.com/open-telemetry/opentelemetry-java-instrumentation/releases/download/v2.10.0/opentelemetry-javaagent.jar /otel/javaagent.jar
COPY --from=build /app/build/libs/auth-service.jar app.jar
RUN chmod 444 /otel/javaagent.jar
ENV PORT=3001 \
    JAVA_TOOL_OPTIONS="-javaagent:/otel/javaagent.jar" \
    OTEL_EXPORTER_OTLP_PROTOCOL=grpc \
    OTEL_METRICS_EXPORTER=none \
    OTEL_LOGS_EXPORTER=none
EXPOSE 3001
USER 1000
CMD ["java", "-jar", "app.jar"]
