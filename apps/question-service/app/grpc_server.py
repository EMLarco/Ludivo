"""Servidor gRPC QuestionService (GRPC_PORT, 50052): lo consume game-service."""
import os
from concurrent import futures

import grpc
from sqlalchemy import select

from app.db import GameSession, SessionLocal
from question.v1 import question_pb2, question_pb2_grpc


class QuestionServicer(question_pb2_grpc.QuestionServiceServicer):
    def GetSessionByJoinCode(self, request, context):
        with SessionLocal() as db:
            s = db.scalar(select(GameSession).where(
                GameSession.join_code == request.join_code.strip().upper(), GameSession.status == "PUBLISHED"))
            if s is None:
                context.abort(grpc.StatusCode.NOT_FOUND, "código de sala no válido")
            return question_pb2.SessionResponse(session=question_pb2.Session(
                id=s.id, teacher_id=s.teacher_id, topic=s.topic, join_code=s.join_code,
                question_count=len(s.questions)))

    def GetQuestions(self, request, context):
        with SessionLocal() as db:
            s = db.get(GameSession, request.session_id)
            if s is None or s.status != "PUBLISHED":
                context.abort(grpc.StatusCode.NOT_FOUND, "sesión no publicada")
            return question_pb2.GetQuestionsResponse(questions=[
                question_pb2.Question(id=q.id, text=q.text, options=q.options, correct_index=q.correct_index,
                                      time_limit_seconds=q.time_limit_seconds)
                for q in s.questions
            ])


def serve(port: int | None = None) -> tuple[grpc.Server, int]:
    """Arranca sin bloquear. port=0 elige uno libre (tests)."""
    server = grpc.server(futures.ThreadPoolExecutor(max_workers=8))
    question_pb2_grpc.add_QuestionServiceServicer_to_server(QuestionServicer(), server)
    bound = server.add_insecure_port(f"[::]:{os.getenv('GRPC_PORT', '50052') if port is None else port}")
    server.start()
    return server, bound
