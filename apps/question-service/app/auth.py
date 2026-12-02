"""Valida el Bearer token contra auth-service por gRPC (ValidateToken): sin secreto JWT compartido."""
import os
from dataclasses import dataclass
from functools import cache

import grpc
from fastapi import Header, HTTPException

from auth.v1 import auth_pb2, auth_pb2_grpc


@dataclass(frozen=True)
class Teacher:
    id: str
    name: str


@cache
def _stub() -> auth_pb2_grpc.AuthServiceStub:
    return auth_pb2_grpc.AuthServiceStub(grpc.insecure_channel(os.getenv("AUTH_GRPC_URL", "auth-service:50051")))


def current_teacher(authorization: str | None = Header(default=None)) -> Teacher:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "falta Bearer token")
    try:
        res = _stub().ValidateToken(
            auth_pb2.ValidateTokenRequest(token=authorization[7:], expected_scope="access"), timeout=2
        )
    except grpc.RpcError as e:
        raise HTTPException(503, f"auth-service no disponible: {e.code().name}") from e
    if not res.valid:
        raise HTTPException(401, res.error_code or "token inválido")
    if res.user.role != auth_pb2.ROLE_TEACHER:
        raise HTTPException(403, "solo docentes")
    return Teacher(res.user.id, res.user.full_name)
