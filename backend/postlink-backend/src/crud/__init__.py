from .user import user_crud
from .post import post_crud
from .comment import comment_crud
from .notification import notification_crud
from .social_identity import social_identity_crud
# from .like import like_crud  # раскомментируем потом

__all__ = [
    "user_crud",
    "post_crud",
    "comment_crud",
    "notification_crud",
    "social_identity_crud",
    # "like_crud",
]
