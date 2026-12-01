from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.db.session import get_db
from app.models.user import User
from app.schemas.schemas import UserOut
from app.core.security import get_admin_user

router = APIRouter()


@router.patch("/{user_id}/grant", response_model=UserOut)
async def grant_access(
    user_id: int,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user),
):
    """Admin manually grants full access to a user."""
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.is_subscribed = True
    await db.commit()
    await db.refresh(user)
    return user


@router.patch("/{user_id}/revoke", response_model=UserOut)
async def revoke_access(
    user_id: int,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user),
):
    """Admin revokes full access from a user."""
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.is_subscribed = False
    await db.commit()
    await db.refresh(user)
    return user
