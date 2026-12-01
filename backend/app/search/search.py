import logging
from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Optional
from groq import Groq

from app.db.session import get_db
from app.models.article import Article
from app.schemas.schemas import SearchResponse, SearchResult, AskRequest, AskResponse, SourceArticle
from app.search.elasticsearch import keyword_search
from app.search.embeddings import semantic_search
from app.core.config import settings

logger = logging.getLogger("rag.pipeline")

router = APIRouter()


def _get_groq_client() -> Groq:
    if not settings.GROQ_API_KEY or settings.GROQ_API_KEY == "your_groq_api_key_here":
        raise HTTPException(status_code=503, detail="GROQ_API_KEY is not configured. Add it to your .env file.")
    return Groq(api_key=settings.GROQ_API_KEY)


@router.get("", response_model=SearchResponse)
async def search(
    q: str = Query(..., min_length=1),
    mode: str = Query("keyword", pattern="^(keyword|semantic|hybrid)$"),
    limit: int = Query(10, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
):
    results = []

    if mode in ("keyword", "hybrid"):
        kw_results = await keyword_search(q, size=limit)
        for r in kw_results:
            # Get slug from DB
            art = await db.execute(select(Article).where(Article.id == r["article_id"]))
            article = art.scalar_one_or_none()
            results.append(SearchResult(
                article_id=r["article_id"],
                title=r["title"],
                slug=article.slug if article else str(r["article_id"]),
                summary=r.get("summary"),
                category=r.get("category"),
                score=round(r["score"], 4),
                search_type="keyword",
            ))

    if mode in ("semantic", "hybrid"):
        sem_results = semantic_search(q, limit=limit)
        seen_ids = {r.article_id for r in results}
        for r in sem_results:
            if r["article_id"] not in seen_ids:
                results.append(SearchResult(
                    article_id=r["article_id"],
                    title=r["title"],
                    slug=r.get("slug", str(r["article_id"])),
                    summary=r.get("summary"),
                    category=r.get("category"),
                    score=round(r["score"], 4),
                    search_type="semantic",
                ))

    # Sort by score descending
    results.sort(key=lambda x: x.score, reverse=True)
    return SearchResponse(query=q, results=results[:limit], total=len(results))


@router.post("/ask", response_model=AskResponse)
async def ask(payload: AskRequest):
    """RAG endpoint: retrieve relevant chunks from ChromaDB, generate answer via Groq."""
    question = payload.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question cannot be empty")

    # 1. Retrieve top-k relevant chunks from ChromaDB
    chunks = semantic_search(question, limit=6)
    if not chunks:
        raise HTTPException(status_code=404, detail="No relevant articles found for this question")

    # 2. Build context from retrieved chunks
    context_parts = []
    for i, chunk in enumerate(chunks, 1):
        context_parts.append(
            f"[Source {i}] {chunk['title']} (category: {chunk.get('category', 'N/A')})\n"
            f"{chunk.get('summary', '')}"
        )
    context = "\n\n".join(context_parts)

    prompt = f"""You are an expert in the chemical industry with deep knowledge of petrochemicals, polymers, and specialty chemicals.
Answer the following question using ONLY the provided context from chemical industry articles.
If the context does not contain enough information, say so clearly.
Be concise, factual, and cite which sources you used (e.g. "According to Source 1...").

Context:
{context}

Question: {question}

Answer:"""

    # 3. Call Groq LLM
    logger.info("[RAG] /ask question='%s' -> %d chunk(s) retrieved, calling Groq model=%s",
                question, len(chunks), settings.GROQ_MODEL)
    client = _get_groq_client()
    completion = client.chat.completions.create(
        model=settings.GROQ_MODEL,
        messages=[{"role": "user", "content": prompt}],
        temperature=0.2,
        max_tokens=1024,
    )
    answer = completion.choices[0].message.content.strip()
    logger.info("[RAG] /ask question='%s' -> answer generated (%d chars), %d source(s)",
                question, len(answer), len(chunks))

    # 4. Build source list
    sources = [
        SourceArticle(
            article_id=c["article_id"],
            title=c["title"],
            slug=c.get("slug", str(c["article_id"])),
            category=c.get("category"),
            score=round(c["score"], 4),
        )
        for c in chunks
    ]

    return AskResponse(
        question=question,
        answer=answer,
        sources=sources,
        model=settings.GROQ_MODEL,
    )
