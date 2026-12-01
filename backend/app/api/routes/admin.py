from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.db.session import get_db
from app.models.user import User
from app.models.article import Article
from app.schemas.schemas import UserOut, ArticleFull
from app.core.security import get_admin_user
from typing import List

# Admin router
router = APIRouter(prefix="/api/admin", tags=["admin"])

@router.get("/Heartbeat")
async def admin_Heartbeat(user = Depends(get_admin_user)):
    return {"status": "ok", "admin_id": user.id}

@router.get("/stats")
async def get_stats(db: AsyncSession = Depends(get_db), admin: User = Depends(get_admin_user)):
    total_users    = (await db.execute(select(func.count()).select_from(User))).scalar()
    subscribed     = (await db.execute(select(func.count()).select_from(User).where(User.is_subscribed == True))).scalar()
    total_articles = (await db.execute(select(func.count()).select_from(Article))).scalar()
    published      = (await db.execute(select(func.count()).select_from(Article).where(Article.is_published == True))).scalar()
    return {
        "total_users": total_users,
        "subscribed_users": subscribed,
        "total_articles": total_articles,
        "published_articles": published,
    }

@router.get("/users", response_model=List[UserOut])
async def list_users(
    page: int = 1,
    size: int = 50,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user),
):
    result = await db.execute(select(User).offset((page - 1) * size).limit(size))
    return result.scalars().all()


@router.get("/articles", response_model=List[ArticleFull])
async def list_all_articles(
    page: int = 1,
    size: int = 100,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user),
):
    """All articles (published and drafts) for the admin Articles tab."""
    result = await db.execute(
        select(Article).order_by(Article.created_at.desc()).offset((page - 1) * size).limit(size)
    )
    return result.scalars().all()


@router.patch("/users/{user_id}/toggle-admin", response_model=UserOut)
async def toggle_admin(user_id: int, db: AsyncSession = Depends(get_db), admin: User = Depends(get_admin_user)):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="User not found")
    user.is_admin = not user.is_admin
    await db.commit()
    await db.refresh(user)
    return user
