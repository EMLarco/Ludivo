from google.protobuf import descriptor as _descriptor
from google.protobuf import message as _message
from collections.abc import Mapping as _Mapping
from typing import ClassVar as _ClassVar, Optional as _Optional, Union as _Union

DESCRIPTOR: _descriptor.FileDescriptor

class Avatar(_message.Message):
    __slots__ = ("color", "hat", "glasses", "accessory")
    COLOR_FIELD_NUMBER: _ClassVar[int]
    HAT_FIELD_NUMBER: _ClassVar[int]
    GLASSES_FIELD_NUMBER: _ClassVar[int]
    ACCESSORY_FIELD_NUMBER: _ClassVar[int]
    color: str
    hat: str
    glasses: str
    accessory: str
    def __init__(self, color: _Optional[str] = ..., hat: _Optional[str] = ..., glasses: _Optional[str] = ..., accessory: _Optional[str] = ...) -> None: ...

class Profile(_message.Message):
    __slots__ = ("id", "display_name", "avatar", "coins")
    ID_FIELD_NUMBER: _ClassVar[int]
    DISPLAY_NAME_FIELD_NUMBER: _ClassVar[int]
    AVATAR_FIELD_NUMBER: _ClassVar[int]
    COINS_FIELD_NUMBER: _ClassVar[int]
    id: str
    display_name: str
    avatar: Avatar
    coins: int
    def __init__(self, id: _Optional[str] = ..., display_name: _Optional[str] = ..., avatar: _Optional[_Union[Avatar, _Mapping]] = ..., coins: _Optional[int] = ...) -> None: ...

class GetProfileRequest(_message.Message):
    __slots__ = ("user_id",)
    USER_ID_FIELD_NUMBER: _ClassVar[int]
    user_id: str
    def __init__(self, user_id: _Optional[str] = ...) -> None: ...

class ProfileResponse(_message.Message):
    __slots__ = ("profile",)
    PROFILE_FIELD_NUMBER: _ClassVar[int]
    profile: Profile
    def __init__(self, profile: _Optional[_Union[Profile, _Mapping]] = ...) -> None: ...

class AwardCoinsRequest(_message.Message):
    __slots__ = ("profile_id", "amount", "origin", "reference_id")
    PROFILE_ID_FIELD_NUMBER: _ClassVar[int]
    AMOUNT_FIELD_NUMBER: _ClassVar[int]
    ORIGIN_FIELD_NUMBER: _ClassVar[int]
    REFERENCE_ID_FIELD_NUMBER: _ClassVar[int]
    profile_id: str
    amount: int
    origin: str
    reference_id: str
    def __init__(self, profile_id: _Optional[str] = ..., amount: _Optional[int] = ..., origin: _Optional[str] = ..., reference_id: _Optional[str] = ...) -> None: ...

class AwardCoinsResponse(_message.Message):
    __slots__ = ("new_balance",)
    NEW_BALANCE_FIELD_NUMBER: _ClassVar[int]
    new_balance: int
    def __init__(self, new_balance: _Optional[int] = ...) -> None: ...
