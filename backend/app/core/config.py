from pydantic_settings import BaseSettings
from typing import List
import os

class Settings(BaseSettings):
    # Database
    DATABASE_URL: str = "postgresql+asyncpg://chemuser:Steph081006*@127.0.0.1:5434/chemdb" # 🌟 HARDCODE ROBUST LOCAL FALLBACK

    # JWT
    SECRET_KEY: str = "3e3aac13a0bcd72dceed8eea903542c025193506e9f3e2e3e9c960f4b3cb3dd8"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30

    # Elasticsearch
    ELASTICSEARCH_URL: str = "http://localhost:9201"

    # Chroma vector DB
    CHROMA_HOST: str = "localhost"
    CHROMA_PORT: int = 8002
    
    # Embeddings
    EMBEDDING_MODEL: str = "sentence-transformers/all-MiniLM-L6-v2"

    # Chroma telemetry (required by chromadb)
    CHROMA_TELEMETRY_ENABLED: bool = False

    # CORS
    ALLOWED_ORIGINS: List[str] = ["http://localhost:3000"]

    class Config:
        env_file = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), ".env")
        env_file_encoding = "utf-8"
        extra = "allow" # 👈 Allow Pydantic to read and bind extra token names cleanly


settings = Settings()
