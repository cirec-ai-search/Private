from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Optional

from app.models.user import User
from app.models.article import Article


async def get_user_by_id(db: AsyncSession, user_id: int) -> Optional[User]:
    result = await db.execute(select(User).where(User.id == user_id))
    return result.scalar_one_or_none()


async def get_user_by_email(db: AsyncSession, email: str) -> Optional[User]:
    result = await db.execute(select(User).where(User.email == email))
    return result.scalar_one_or_none()


async def get_article_by_slug(db: AsyncSession, slug: str) -> Optional[Article]:
    result = await db.execute(select(Article).where(Article.slug == slug, Article.is_published == True))
    return result.scalar_one_or_none()
