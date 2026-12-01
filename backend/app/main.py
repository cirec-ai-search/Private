import os
os.environ["CHROMA_TELEMETRY"] = "False"   # Disable Chroma telemetry globally

import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Optional

from app.core.config import settings
from app.db.session import init_db, get_db
from app.models.article import Article
from app.search.elasticsearch import keyword_search  # High-speed search index dependency
from app.search.chroma import get_chroma_client

# Correctly import the explicit router object from your clean 42-line search file
from app.api.routes.articles_search import router as isolated_articles_search

print(">>> MAIN.PY LOADED <<<")
print(">>> IMPORTING ROUTERS <<<")


# 🚨 1. FORCE THE EXPLICIT IMPORT HERE AT THE TOP LEVEL (SAFE & OUTSIDE THE TRY BLOCK)
from app.api.routes.rubber import router as rubber
from app.api.routes.articles import router as articles

print(">>> MAIN.PY LOADED <<<")
print(">>> IMPORTING ROUTERS <<<")

try:
    from app.api.routes.auth import router as auth
    from app.api.routes.users import router as users
    from app.api.routes.search import router as search
    from app.api.routes.subscriptions import router as subscriptions
    from app.api.routes.admin import router as admin
    from app.api.routes.metadata import router as metadata
    from app.api.routes.methanol import router as methanol_router
    from app.api.routes import methanol_regional
    
    print(">>> ROUTERS IMPORTED OK <<<")
except Exception as e:
    print(">>> ROUTER IMPORT FAILED <<<")
    print(e)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s"
)

# ─── LIFESPAN MANAGEMENT ───────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        logging.info("Starting application… Initialising DB")
        await init_db()
        logging.info("DB initialised successfully.")
    except Exception as e:
        logging.error("DB init failed: %s", e)
    yield

# ─── FASTAPI INSTANCE DEFINITION ───────────────────────────
app = FastAPI(
    title="Chemical Knowledge Platform API",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan
)

# ─── CORS SECURITY HANDSHAKE CONFIGURATION ─────────────────
app.add_middleware(
    
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000"
    ], 
    allow_credentials=True,  
    allow_methods=["*"],
    allow_headers=["*"],
)
from fastapi import Request
from fastapi.responses import JSONResponse

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logging.exception("Unhandled error on %s", request.url.path)
    return JSONResponse(
        status_code=500,
        content={"detail": str(exc)},
        headers={"Access-Control-Allow-Origin": "http://localhost:3000"},
    )

# Static asset mounts
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")


# ─── CORE GLOBAL SEARCH ENGINE INTERFACE GATEWAY ───────────

@app.get("/api/search")
async def global_public_search_gateway(
    q: str = "",
    in_description: bool = Query(False, alias="in_description"),  # Captures frontend checkbox toggle state
    db: AsyncSession = Depends(get_db)
):
    """
    Absolute global route bypasses sub-router prefix collisions.
    Queries Elasticsearch first, and instantly falls back to a deep database 
    SQL ILIKE scan if the search index yields zero results.
    """
    if not q or not q.strip():
        return {
            "results": [],
            "items": [],
            "data": []
        }
        
    search_term = q.strip()
    sql_term = f"%{search_term}%"
    formatted_results = []

    # 1️⃣ FIRST LAYER: Elasticsearch Index Search
    try:
        search_hits = await keyword_search(query=search_term)
        if search_hits:
            for hit in search_hits:
                src = hit.get("_source", hit) if isinstance(hit, dict) else hit
                
                if hasattr(src, "get"):
                    title_val = src.get("title") or "Untitled Intelligence Abstract"
                    content_val = src.get("content") or src.get("summary") or src.get("text") or ""
                    category_val = src.get("category") or "Chemicals"
                    raw_date = src.get("created_at")
                else:
                    title_val = getattr(src, "title", "Untitled Intelligence Abstract")
                    content_val = getattr(src, "content", getattr(src, "summary", getattr(src, "text", "")))
                    category_val = getattr(src, "category", "Chemicals")
                    raw_date = getattr(src, "created_at", None)

                iso_date_str = raw_date.isoformat() if hasattr(raw_date, 'isoformat') else str(raw_date) if raw_date else None
                score_val = hit.get("_score", 0) if isinstance(hit, dict) else getattr(hit, "_score", 0)
                
                formatted_results.append({
                    "title": title_val,
                    "content": content_val,
                    "text": content_val,
                    "category": category_val,
                    "score": score_val,
                    "confidence_score": score_val,
                    "date": iso_date_str,
                    "published_date": iso_date_str
                })
    except Exception as es_err:
        logging.error("Elasticsearch step bypassed: %s", es_err)

    # 2️⃣ SECOND LAYER: PostgreSQL SQL Fallback Safety Net
    if not formatted_results:
        try:
            if in_description:
                condition = (Article.title.ilike(sql_term)) | (Article.content.ilike(sql_term))
            else:
                condition = Article.title.ilike(sql_term)

            query_stmt = select(Article).where(
                (Article.is_published == True) & condition
            ).order_by(Article.created_at.desc()).limit(100)
            
            db_result = await db.execute(query_stmt)
            db_articles = db_result.scalars().all()

            for art in db_articles:
                iso_date_str = art.created_at.isoformat() if art.created_at else None
                formatted_results.append({
                    "title": str(art.title),
                    "content": str(art.content),
                    "text": str(art.content),
                    "category": str(art.category or "Chemicals"),
                    "score": 1.0,
                    "confidence_score": 1.0,
                    "date": iso_date_str,
                    "published_date": iso_date_str
                })
        except Exception as db_err:
            logging.error("Direct Database Fallback Failure: %s", db_err)

    return {
        "results": formatted_results,
        "items": formatted_results,
        "data": formatted_results
    }


# ─── ROUTER MOUNT MATRIX DEFINITIONS ─────────────────────────

app.include_router(auth,                    prefix="/api/auth",          tags=["auth"])
app.include_router(users,                   prefix="/api/users",         tags=["users"])
app.include_router(search,                  prefix="/api",               tags=["search"])
app.include_router(subscriptions,           prefix="/api/subscriptions", tags=["subscriptions"])
app.include_router(admin,                   prefix="/api/admin",         tags=["admin"])
app.include_router(methanol_router,         prefix="/api/methanol",      tags=["methanol"])

# 🌟 FIXED: Mounted cleanly directly to app matching the rubber layout scheme
app.include_router(methanol_regional.router, prefix="/api/methanol-regional", tags=["methanol-regional"])

app.include_router(metadata,                prefix="/api/metadata",      tags=["metadata"])
app.include_router(rubber,                  prefix="/api/rubber",        tags=["rubber"])


# Mounts your full pgvector + Groq AI + Paywall router to /api/articles
app.include_router(articles, prefix="/api/articles", tags=["articles"])

# ─── UTILITY HEALTH INTERFACES ───────────────────────────────

@app.get("/api/health")
async def health():
    return {"status": "ok"}

@app.get("/api/test-chroma")
async def test_chroma(q: Optional[str] = Query("SIBUR")):
    """
    Diagnostic route accepts dynamic string params to verify 
    ChromaDB vector lookup stability for any target producer.
    """
    client = get_chroma_client()
    collection = client.get_or_create_collection("test_collection")

    collection.add(
        ids=["1"],
        documents=["Methanol production increased in Russia"]
    )

    result = collection.query(
        query_texts=[q.strip()],
        n_results=1
    )
    return result







