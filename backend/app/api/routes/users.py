from fastapi import APIRouter, Depends
from app.models.user import User
from app.schemas.schemas import UserOut
from app.core.security import get_current_active_user

router = APIRouter()

@router.get("/me", response_model=UserOut)
async def get_me(user: User = Depends(get_current_active_user)):
    return user
