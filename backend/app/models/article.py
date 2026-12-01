from sqlalchemy import Column, Integer, String, Boolean, DateTime, Date, Text, ForeignKey, ARRAY
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.db.base import Base


class Article(Base):
    __tablename__ = "articles"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False, index=True)
    slug = Column(String, unique=True, nullable=False, index=True)
    summary = Column(Text, nullable=True)          # short preview for guests
    content = Column(Text, nullable=False)          # full content (subscribers only)
    category = Column(String, nullable=True, index=True)
    
    # 🎯 NEW: Operational issue attributes mapped from the legacy database manifest
    issue_num = Column(Integer, nullable=True, index=True)      # e.g., 206
    published_month = Column(String, nullable=True, index=True)  # e.g., "January"
    published_date = Column(Date, nullable=True, index=True)    # editorial issue date, distinct from created_at
    
    tags = Column(ARRAY(String), default=[])
    is_published = Column(Boolean, default=False)
    author_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    author = relationship("User", back_populates="articles")

