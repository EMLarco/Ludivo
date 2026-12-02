import secrets
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import ai, mq
from app.auth import Teacher, current_teacher
from app.db import GameSession, Question, SessionLocal, get_db

router = APIRouter(prefix="/api/sessions")

_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # sin 0/O ni 1/I


class CreateSession(BaseModel):
    topic: str = Field(min_length=3, max_length=120)
    questionCount: int = Field(5, ge=1, le=20)
    difficulty: Literal["easy", "medium", "hard"] = "medium"


class PatchQuestion(BaseModel):
    text: str | None = Field(None, min_length=5, max_length=500)
    options: list[str] | None = Field(None, min_length=2, max_length=4)
    correctIndex: int | None = Field(None, ge=0)
    status: Literal["PENDING", "APPROVED"] | None = None


def _question_out(q: Question) -> dict:
    return {
        "id": q.id, "position": q.position, "text": q.text, "options": q.options,
        "correctIndex": q.correct_index, "timeLimitSeconds": q.time_limit_seconds, "status": q.status,
    }


def _session_out(s: GameSession) -> dict:
    return {
        "id": s.id, "topic": s.topic, "questionCount": s.question_count, "difficulty": s.difficulty,
        "status": s.status, "joinCode": s.join_code, "aiSource": s.ai_source,
        "questions": [_question_out(q) for q in s.questions],
    }


def _owned(db: Session, session_id: str, teacher: Teacher) -> GameSession:
    s = db.get(GameSession, session_id)
    if s is None or s.teacher_id != teacher.id:
        raise HTTPException(404, "sesión no encontrada")
    return s


@router.post("", status_code=202)
def create_session(body: CreateSession, teacher: Teacher = Depends(current_teacher), db: Session = Depends(get_db)):
    s = GameSession(teacher_id=teacher.id, topic=body.topic.strip(), question_count=body.questionCount,
                    difficulty=body.difficulty)
    db.add(s)
    db.commit()
    out = _session_out(s)  # antes de publicar: el worker puede ir más rápido que esta respuesta
    try:
        mq.publish_generate({"sessionId": s.id})
    except Exception as e:
        s.status = "FAILED"
        db.commit()
        raise HTTPException(503, "cola de IA no disponible") from e
    return out


@router.get("")
def list_sessions(teacher: Teacher = Depends(current_teacher), db: Session = Depends(get_db)):
    rows = db.scalars(select(GameSession).where(GameSession.teacher_id == teacher.id)
                      .order_by(GameSession.created_at.desc()))
    return [_session_out(s) for s in rows]


@router.get("/{session_id}")
def get_session(session_id: str, teacher: Teacher = Depends(current_teacher), db: Session = Depends(get_db)):
    return _session_out(_owned(db, session_id, teacher))


@router.patch("/{session_id}/questions/{question_id}")
def patch_question(session_id: str, question_id: str, body: PatchQuestion,
                   teacher: Teacher = Depends(current_teacher), db: Session = Depends(get_db)):
    s = _owned(db, session_id, teacher)
    if s.status != "READY":
        raise HTTPException(409, f"no se puede editar una sesión en estado {s.status}")
    q = next((q for q in s.questions if q.id == question_id), None)
    if q is None:
        raise HTTPException(404, "pregunta no encontrada")
    options = body.options if body.options is not None else q.options
    correct = body.correctIndex if body.correctIndex is not None else q.correct_index
    if correct >= len(options):
        raise HTTPException(422, "correctIndex fuera de rango")
    q.options, q.correct_index = options, correct
    if body.text is not None:
        q.text = body.text
    if body.status is not None:
        q.status = body.status
    db.commit()
    return _question_out(q)


@router.post("/{session_id}/publish")
def publish(session_id: str, teacher: Teacher = Depends(current_teacher), db: Session = Depends(get_db)):
    s = _owned(db, session_id, teacher)
    if s.status == "PUBLISHED":
        return _session_out(s)  # idempotente
    if s.status != "READY" or not s.questions:
        raise HTTPException(409, f"la sesión no está lista (estado {s.status})")
    for q in s.questions:
        q.status = "APPROVED"
    while True:
        code = "".join(secrets.choice(_CODE_ALPHABET) for _ in range(6))
        if db.scalar(select(GameSession.id).where(GameSession.join_code == code)) is None:
            break
    s.join_code, s.status = code, "PUBLISHED"
    db.commit()
    return _session_out(s)


def process_generate(job: dict) -> None:
    """Handler del worker `ai.generate`. Idempotente: solo actúa si la sesión sigue en GENERATING."""
    with SessionLocal() as db:
        s = db.get(GameSession, job["sessionId"])
        if s is None or s.status != "GENERATING":
            return
        drafts, source = ai.generate(s.topic, s.question_count, s.difficulty)
        s.questions = [
            Question(position=i, text=d.text, options=d.options, correct_index=d.correctIndex)
            for i, d in enumerate(drafts)
        ]
        s.ai_source, s.status = source, "READY"
        db.commit()
