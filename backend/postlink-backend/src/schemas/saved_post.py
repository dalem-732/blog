from pydantic import BaseModel
from uuid import UUID
from datetime import datetime


class SavedPostResponse(BaseModel):
    post_id: UUID
    user_id: UUID
    created_at: datetime

    model_config = {
        "from_attributes": True
    }
