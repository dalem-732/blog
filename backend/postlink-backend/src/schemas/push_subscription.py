# src/schemas/push_subscription.py
from pydantic import BaseModel, Field
from uuid import UUID
from datetime import datetime
from typing import Optional


class PushKeys(BaseModel):
    p256dh: str
    auth: str


class PushSubscriptionCreate(BaseModel):
    user_id: UUID
    endpoint: str = Field(..., max_length=500)
    keys: PushKeys
    user_agent: Optional[str] = None


class PushSubscriptionUpdate(BaseModel):
    is_active: Optional[bool] = None


class PushSubscriptionResponse(BaseModel):
    id: UUID
    user_id: UUID
    endpoint: str
    created_at: datetime
    is_active: bool

    class Config:
        from_attributes = True


class PushNotification(BaseModel):
    title: str
    body: str
    url: str = "/"
    icon: Optional[str] = None
    badge: Optional[str] = None
    data: Optional[dict] = None