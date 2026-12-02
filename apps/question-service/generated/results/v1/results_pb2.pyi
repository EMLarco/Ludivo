from google.protobuf.internal import containers as _containers
from google.protobuf import descriptor as _descriptor
from google.protobuf import message as _message
from collections.abc import Iterable as _Iterable, Mapping as _Mapping
from typing import ClassVar as _ClassVar, Optional as _Optional, Union as _Union

DESCRIPTOR: _descriptor.FileDescriptor

class PlayerReport(_message.Message):
    __slots__ = ("player_id", "display_name_used", "score", "accuracy", "coins_awarded", "coins_persisted", "game_specific_stats_json")
    PLAYER_ID_FIELD_NUMBER: _ClassVar[int]
    DISPLAY_NAME_USED_FIELD_NUMBER: _ClassVar[int]
    SCORE_FIELD_NUMBER: _ClassVar[int]
    ACCURACY_FIELD_NUMBER: _ClassVar[int]
    COINS_AWARDED_FIELD_NUMBER: _ClassVar[int]
    COINS_PERSISTED_FIELD_NUMBER: _ClassVar[int]
    GAME_SPECIFIC_STATS_JSON_FIELD_NUMBER: _ClassVar[int]
    player_id: str
    display_name_used: str
    score: int
    accuracy: float
    coins_awarded: int
    coins_persisted: bool
    game_specific_stats_json: str
    def __init__(self, player_id: _Optional[str] = ..., display_name_used: _Optional[str] = ..., score: _Optional[int] = ..., accuracy: _Optional[float] = ..., coins_awarded: _Optional[int] = ..., coins_persisted: _Optional[bool] = ..., game_specific_stats_json: _Optional[str] = ...) -> None: ...

class SaveReportRequest(_message.Message):
    __slots__ = ("session_id", "teacher_id", "game_type", "selection_summary_json", "summary_json", "player_reports")
    SESSION_ID_FIELD_NUMBER: _ClassVar[int]
    TEACHER_ID_FIELD_NUMBER: _ClassVar[int]
    GAME_TYPE_FIELD_NUMBER: _ClassVar[int]
    SELECTION_SUMMARY_JSON_FIELD_NUMBER: _ClassVar[int]
    SUMMARY_JSON_FIELD_NUMBER: _ClassVar[int]
    PLAYER_REPORTS_FIELD_NUMBER: _ClassVar[int]
    session_id: str
    teacher_id: str
    game_type: str
    selection_summary_json: str
    summary_json: str
    player_reports: _containers.RepeatedCompositeFieldContainer[PlayerReport]
    def __init__(self, session_id: _Optional[str] = ..., teacher_id: _Optional[str] = ..., game_type: _Optional[str] = ..., selection_summary_json: _Optional[str] = ..., summary_json: _Optional[str] = ..., player_reports: _Optional[_Iterable[_Union[PlayerReport, _Mapping]]] = ...) -> None: ...

class SaveReportResponse(_message.Message):
    __slots__ = ("report_id",)
    REPORT_ID_FIELD_NUMBER: _ClassVar[int]
    report_id: str
    def __init__(self, report_id: _Optional[str] = ...) -> None: ...
