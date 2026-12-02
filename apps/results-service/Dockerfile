# Contexto de build: raíz del repo (ver docker-compose.yml)
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY apps/results-service/ .
# Los tests corren en el build: si fallan, `docker compose build` falla.
RUN dotnet test tests/ResultsService.Tests.csproj -c Release \
 && dotnet publish ResultsService.csproj -c Release -o /out --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:8.0-alpine AS runtime
WORKDIR /app
COPY --from=build /out .
ENV PORT=3004
EXPOSE 3004
USER app
CMD ["dotnet", "ResultsService.dll"]
