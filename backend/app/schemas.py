from pydantic import BaseModel, EmailStr
from typing import Optional, List
from datetime import datetime, date


# ─── Auth ──────────────────────────────────────────────────
class RegisterRequest(BaseModel):
    email: EmailStr
    password: str
    full_name: Optional[str] = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


# ─── User ──────────────────────────────────────────────────
class UserOut(BaseModel):
    id: int
    email: str
    full_name: Optional[str]
    is_subscribed: bool
    is_admin: bool
    created_at: datetime

    class Config:
        from_attributes = True


# ─── Article ───────────────────────────────────────────────
class ArticleCreate(BaseModel):
    title: str
    summary: Optional[str] = None
    content: str
    category: Optional[str] = None
    published_date: Optional[date] = None
    tags: List[str] = []
    is_published: bool = False


class ArticleUpdate(BaseModel):
    title: Optional[str] = None
    summary: Optional[str] = None
    content: Optional[str] = None
    category: Optional[str] = None
    published_date: Optional[date] = None
    tags: Optional[List[str]] = None
    is_published: Optional[bool] = None


class ArticlePreview(BaseModel):
    """Returned to guests — no full content."""
    id: int
    title: str
    slug: str
    summary: Optional[str]
    category: Optional[str]
    published_date: Optional[date] = None
    tags: List[str]
    created_at: datetime

    class Config:
        from_attributes = True


class ArticleFull(ArticlePreview):
    """Returned to subscribers — includes full content."""
    content: str


# ─── Search ────────────────────────────────────────────────
class SearchResult(BaseModel):
    article_id: int
    title: str
    slug: str
    summary: Optional[str]
    category: Optional[str]
    score: float
    search_type: str  # "keyword" | "semantic"


class SearchResponse(BaseModel):
    query: str
    results: List[SearchResult]
    total: int


# ─── RAG / Ask ─────────────────────────────────────────────
class AskRequest(BaseModel):
    question: str


class SourceArticle(BaseModel):
    article_id: int
    title: str
    slug: str
    category: Optional[str]
    score: float


class AskResponse(BaseModel):
    question: str
    answer: str
    sources: List[SourceArticle]
    model: str


