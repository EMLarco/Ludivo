import pytest
from fastapi.testclient import TestClient

from app import ai, mq, sessions
from app.auth import Teacher, current_teacher
from app.main import app

TEACHER = Teacher("teacher-1", "Profe")


@pytest.fixture
def client(monkeypatch):
    # El "broker" procesa en línea: create -> worker -> READY dentro de la misma petición.
    monkeypatch.setattr(mq, "publish_generate", sessions.process_generate)
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    app.dependency_overrides[current_teacher] = lambda: TEACHER
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def _create(c, **kw):
    r = c.post("/api/sessions", json={"topic": "Revolución Francesa", **kw})
    assert r.status_code == 202, r.text
    return r.json()["id"]


def test_create_generates_pending_questions_with_fallback(client):
    sid = _create(client)
    s = client.get(f"/api/sessions/{sid}").json()
    assert s["status"] == "READY"
    assert s["aiSource"] == "fallback"
    assert len(s["questions"]) == 5
    assert all(q["status"] == "PENDING" for q in s["questions"])
    assert "Revolución Francesa" in s["questions"][0]["options"]


def test_patch_question_and_publish_gives_join_code(client):
    sid = _create(client, questionCount=3)
    q = client.get(f"/api/sessions/{sid}").json()["questions"][0]

    r = client.patch(f"/api/sessions/{sid}/questions/{q['id']}",
                     json={"text": "¿En qué año empezó la Revolución Francesa?",
                           "options": ["1789", "1810", "1492"], "correctIndex": 0})
    assert r.status_code == 200 and r.json()["options"] == ["1789", "1810", "1492"]
    bad = client.patch(f"/api/sessions/{sid}/questions/{q['id']}", json={"correctIndex": 3})
    assert bad.status_code == 422

    pub = client.post(f"/api/sessions/{sid}/publish").json()
    assert pub["status"] == "PUBLISHED"
    assert len(pub["joinCode"]) == 6
    assert all(q["status"] == "APPROVED" for q in pub["questions"])
    assert client.post(f"/api/sessions/{sid}/publish").json()["joinCode"] == pub["joinCode"]  # idempotente
    assert client.patch(f"/api/sessions/{sid}/questions/{q['id']}", json={"text": "otra cosa más"}).status_code == 409


def test_other_teacher_cannot_see_session(client):
    sid = _create(client)
    app.dependency_overrides[current_teacher] = lambda: Teacher("teacher-2", "Otro")
    assert client.get(f"/api/sessions/{sid}").status_code == 404


def test_broker_down_marks_failed(client, monkeypatch):
    def boom(_job):
        raise ConnectionError("rabbitmq caído")

    monkeypatch.setattr(mq, "publish_generate", boom)
    r = client.post("/api/sessions", json={"topic": "Fotosíntesis"})
    assert r.status_code == 503
    assert client.get("/api/sessions").json()[0]["status"] == "FAILED"


def test_requires_bearer_token():
    with TestClient(app) as c:
        assert c.get("/api/sessions").status_code == 401


def test_openai_failure_falls_back(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-" + "x" * 40)

    def fail(*_a, **_kw):
        raise TimeoutError("openai no responde")

    monkeypatch.setattr(ai.httpx, "post", fail)
    questions, source = ai.generate("Volcanes", 7, "easy")
    assert source == "fallback" and len(questions) == 7
