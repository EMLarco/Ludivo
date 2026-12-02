from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_ok():
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_metrics_exposed():
    r = client.get("/metrics")
    assert r.status_code == 200
    assert "python_info" in r.text


def test_generated_stubs_importable():
    from question.v1 import question_pb2
    from auth.v1 import auth_pb2_grpc  # noqa: F401  (gRPC stub compila con el runtime instalado)

    assert question_pb2.DESCRIPTOR.package == "question.v1"
