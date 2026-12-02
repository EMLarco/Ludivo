import json
from types import SimpleNamespace

import grpc
import pytest
from fastapi.testclient import TestClient

from app import grpc_server, mq, sessions
from app.auth import Teacher, current_teacher
from app.main import app
from question.v1 import question_pb2, question_pb2_grpc


@pytest.fixture
def published(monkeypatch):
    monkeypatch.setattr(mq, "publish_generate", sessions.process_generate)
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    app.dependency_overrides[current_teacher] = lambda: Teacher("t-grpc", "Profe")
    with TestClient(app) as c:
        sid = c.post("/api/sessions", json={"topic": "Volcanes", "questionCount": 3}).json()["id"]
        code = c.post(f"/api/sessions/{sid}/publish").json()["joinCode"]
        yield sid, code
    app.dependency_overrides.clear()


def test_grpc_session_by_code_and_questions(published):
    sid, code = published
    server, port = grpc_server.serve(port=0)
    try:
        stub = question_pb2_grpc.QuestionServiceStub(grpc.insecure_channel(f"localhost:{port}"))
        s = stub.GetSessionByJoinCode(question_pb2.GetSessionByJoinCodeRequest(join_code=code.lower())).session
        assert (s.id, s.teacher_id, s.question_count) == (sid, "t-grpc", 3)

        qs = stub.GetQuestions(question_pb2.GetQuestionsRequest(session_id=sid)).questions
        assert len(qs) == 3 and qs[0].time_limit_seconds == 20 and len(qs[0].options) >= 2

        with pytest.raises(grpc.RpcError) as e:
            stub.GetSessionByJoinCode(question_pb2.GetSessionByJoinCodeRequest(join_code="ZZZZZZ"))
        assert e.value.code() == grpc.StatusCode.NOT_FOUND
    finally:
        server.stop(0)


class FakeChannel:
    def __init__(self):
        self.calls = []

    def basic_ack(self, tag):
        self.calls.append(("ack", tag))

    def basic_nack(self, tag, requeue):
        self.calls.append(("nack", tag, requeue))

    def basic_publish(self, exchange, routing_key, body, properties):
        self.calls.append(("republish", routing_key, properties.headers["x-retries"]))


def _deliver(handler, retries=None):
    ch = FakeChannel()
    props = SimpleNamespace(headers=None if retries is None else {"x-retries": retries})
    mq.handle_delivery(ch, SimpleNamespace(delivery_tag=7), props, json.dumps({"sessionId": "x"}).encode(), handler)
    return ch.calls


def test_worker_retries_then_dead_letters(monkeypatch):
    monkeypatch.setattr(mq, "_backoff", lambda _n: None)

    def boom(_job):
        raise RuntimeError("BD caída")

    assert _deliver(boom) == [("republish", "ai.generate", 1), ("ack", 7)]
    assert _deliver(boom, retries=2) == [("republish", "ai.generate", 3), ("ack", 7)]
    assert _deliver(boom, retries=3) == [("nack", 7, False)]  # -> ai.generate.dlq
    assert _deliver(lambda _job: None) == [("ack", 7)]
