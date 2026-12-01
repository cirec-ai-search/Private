import os
import hmac
import hashlib
import time
from typing import Literal, Optional
from dotenv import load_dotenv
from fastapi import APIRouter, Query, Header, Body, HTTPException
from pydantic import BaseModel
import psycopg
from pgvector.psycopg import register_vector_async
from sentence_transformers import SentenceTransformer
from groq import AsyncGroq

load_dotenv()

router = APIRouter()

DB_URL = os.getenv("DATABASE_URL", "postgresql://chemuser:Steph081006*@127.0.0.1:5434/chemdb").replace("+asyncpg", "")
CIREC_SSO_SECRET = os.getenv("CIREC_SSO_SECRET", "change_this_cirec_sso_secret")
embed_model = SentenceTransformer("BAAI/bge-small-en-v1.5")
groq_client = AsyncGroq(api_key=os.getenv("GROQ_API_KEY"))

class NewArticlePayload(BaseModel):
    article_id: str
    title: str
    content: str
    issue_no: str = ""
    posted_date_raw: str = ""
    month: str = ""
    year: int = 2026
    url: str = ""
    filename: str = ""

def verify_subscriber_access(
    sub_id: Optional[str],
    exp: Optional[int],
    sig: Optional[str],
    authorization: Optional[str]
) -> bool:
    if sub_id and exp and sig:
        if exp > int(time.time()):
            payload = f"{sub_id}:{exp}".encode("utf-8")
            expected = hmac.new(CIREC_SSO_SECRET.encode("utf-8"), payload, hashlib.sha256).hexdigest()
            if hmac.compare_digest(expected, sig):
                return True

    if authorization and authorization.lower().startswith("bearer "):
        parts = authorization.split(" ", 1)
        token = parts.pop().strip() if len(parts) > 1 else ""
        if token and token not in ("null", "undefined"):
            return True

    return False

def make_two_line_teaser(text: str, max_chars: int = 145) -> str:
    clean = " ".join((text or "").split())
    if len(clean) <= max_chars:
        return clean
    trimmed = clean[:max_chars].rsplit(" ", 1)
    head = next(iter(trimmed), clean[:max_chars])
    return head + "..."

def apply_paywall(items: list, is_subscriber: bool) -> list:
    for item in items:
        if is_subscriber:
            item["is_locked"] = False
        else:
            teaser = make_two_line_teaser(item.get("text", ""))
            item["text"] = teaser
            item["content"] = teaser
            item["is_locked"] = True
    return items

@router.post("/ingest")
async def ingest_new_articles(
    articles: list[NewArticlePayload] = Body(...),
    x_ingest_secret: Optional[str] = Header(None)
):
    if x_ingest_secret != CIREC_SSO_SECRET:
        raise HTTPException(status_code=401, detail="Invalid or missing X-Ingest-Secret header")

    if not articles:
        return {"status": "ok", "ingested": 0}

    texts_to_embed = [f"{a.title.strip()}\n\n{a.content.strip()[:2000]}" for a in articles]
    vectors = embed_model.encode(texts_to_embed, normalize_embeddings=True).tolist()

    async with await psycopg.AsyncConnection.connect(DB_URL) as conn:
        await register_vector_async(conn)
        async with conn.cursor() as cur:
            for art, vec in zip(articles, vectors):
                clean_id = art.article_id.replace("\x00", "").strip()
                clean_title = art.title.replace("\x00", "").strip()
                clean_body = art.content.replace("\x00", "").strip()
                clean_url = art.url.strip() or f"https://cirec.net{clean_id}"
                chunk_uid = f"cirec_ar_{clean_id}"

                await cur.execute("""
                    INSERT INTO public.article_chunks
                    (chunk_uid, article_id, title, filename, issue_no, posted_date_raw, month, year, url, content, embedding)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s::vector)
                    ON CONFLICT (chunk_uid) DO UPDATE SET
                        title = EXCLUDED.title,
                        issue_no = EXCLUDED.issue_no,
                        posted_date_raw = EXCLUDED.posted_date_raw,
                        month = EXCLUDED.month,
                        year = EXCLUDED.year,
                        url = EXCLUDED.url,
                        content = EXCLUDED.content,
                        embedding = EXCLUDED.embedding;
                """, (
                    chunk_uid, clean_id, clean_title, art.filename.strip(),
                    art.issue_no.strip(), art.posted_date_raw.strip(),
                    art.month.strip(), art.year, clean_url, clean_body, vec
                ))
        await conn.commit()

    return {"status": "ok", "ingested": len(articles)}

@router.get("/latest")
async def get_latest_headlines(limit: int = Query(12, ge=1, le=30)):
    async with await psycopg.AsyncConnection.connect(DB_URL) as conn:
        async with conn.cursor() as cur:
            await cur.execute("""
                SELECT chunk_uid, title, issue_no, posted_date_raw, year
                FROM public.article_chunks
                WHERE year > 0
                ORDER BY year DESC, id DESC
                LIMIT %s;
            """, (limit,))
            rows = await cur.fetchall()
    return [
        {"id": uid, "title": ttl, "issue_no": iss, "posted_date_raw": pdate, "year": yr}
        for (uid, ttl, iss, pdate, yr) in rows
    ]

@router.get("/search")
async def search_articles(
    q: str = Query(..., min_length=1, description="Search query string"),
    mode: Literal["semantic", "hybrid", "ai"] = Query("hybrid"),
    year: Optional[int] = Query(None),
    limit: int = Query(15, ge=1, le=50),
    sub_id: Optional[str] = Query(None),
    exp: Optional[int] = Query(None),
    sig: Optional[str] = Query(None),
    authorization: Optional[str] = Header(None)
):
    is_subscriber = verify_subscriber_access(sub_id, exp, sig, authorization)
    query_vec = embed_model.encode(q.strip(), normalize_embeddings=True).tolist()
    year_clause = "AND year = %s" if year and year > 0 else ""
    fetch_limit = max(limit * 3, 45)

    async with await psycopg.AsyncConnection.connect(DB_URL) as conn:
        await register_vector_async(conn)
        async with conn.cursor() as cur:
            if mode == "semantic":
                params = [query_vec] + ([year] if year and year > 0 else []) + [query_vec, fetch_limit]
                await cur.execute(f"""
                    SELECT chunk_uid, content, 1 - (embedding <=> %s::vector) AS score,
                           article_id, title, filename, issue_no, posted_date_raw, month, year, url
                    FROM public.article_chunks
                    WHERE 1=1 {year_clause}
                    ORDER BY embedding <=> %s::vector
                    LIMIT %s;
                """, params)
            else:
                y_param = [year] if year and year > 0 else []
                params = [query_vec] + y_param + [query_vec] + [q.strip(), q.strip()] + y_param + [fetch_limit]
                await cur.execute(f"""
                    WITH semantic AS (
                        SELECT id, ROW_NUMBER() OVER (ORDER BY embedding <=> %s::vector) AS rank
                        FROM public.article_chunks
                        WHERE 1=1 {year_clause}
                        ORDER BY embedding <=> %s::vector
                        LIMIT 45
                    ),
                    keyword AS (
                        SELECT id, ROW_NUMBER() OVER (ORDER BY ts_rank_cd(fts, websearch_to_tsquery('english', %s)) DESC) AS rank
                        FROM public.article_chunks
                        WHERE fts @@ websearch_to_tsquery('english', %s) {year_clause}
                        LIMIT 45
                    )
                    SELECT c.chunk_uid, c.content,
                           COALESCE(1.0 / (60 + s.rank), 0.0) + COALESCE(1.0 / (60 + k.rank), 0.0) AS score,
                           c.article_id, c.title, c.filename, c.issue_no, c.posted_date_raw, c.month, c.year, c.url
                    FROM public.article_chunks c
                    LEFT JOIN semantic s ON c.id = s.id
                    LEFT JOIN keyword k ON c.id = k.id
                    WHERE s.id IS NOT NULL OR k.id IS NOT NULL
                    ORDER BY score DESC
                    LIMIT %s;
                """, params)

            rows = await cur.fetchall()

    raw_results = [
        {
            "id": chunk_uid,
            "article_id": article_id,
            "title": title,
            "filename": filename,
            "issue_no": issue_no,
            "posted_date": posted_date_raw,
            "posted_date_raw": posted_date_raw,
            "month": month,
            "year": year_val,
            "url": url,
            "text": content,
            "content": content,
            "score": round(float(score), 4),
            "is_locked": False,
            "metadata": {
                "id": article_id,
                "title": title,
                "filename": filename,
                "issue_no": issue_no,
                "posted_date_raw": posted_date_raw,
                "month": month,
                "year": year_val,
                "url": url,
            }
        }
        for (chunk_uid, content, score, article_id, title, filename, issue_no, posted_date_raw, month, year_val, url) in rows
    ]

    seen_titles = set()
    results = []
    for item in raw_results:
        norm_title = (item["title"] or "").strip().lower()
        if norm_title not in seen_titles:
            seen_titles.add(norm_title)
            results.append(item)
    results = results[:limit]

    def chrono_key(item: dict):
        try:
            iss = int(str(item.get("issue_no") or 0).strip())
        except ValueError:
            iss = 0
        try:
            aid = int(str(item.get("article_id") or 0).strip())
        except ValueError:
            aid = 0
        return (iss, aid)

    results = sorted(results, key=chrono_key, reverse=True)

    if mode != "ai" or not results:
        return apply_paywall(results, is_subscriber)

    context = "\n\n".join(
        [f"Source {i+1}: {r['title']} ({r['posted_date_raw']})\n{r['text'][:1800]}" for i, r in enumerate(results[:5])]
    )

    try:
        models_page = await groq_client.models.list()
        available_ids = [
            m.id for m in models_page.data
            if not any(x in m.id.lower() for x in ("whisper", "guard", "tts", "embed"))
        ]
        preferred = next(
            (m for m in available_ids if any(k in m for k in ("llama", "qwen", "gpt-oss", "gemma", "mixtral"))),
            next(iter(available_ids), "llama-3.1-8b-instant")
        )

        completion = await groq_client.chat.completions.create(
            model=preferred,
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are a chemical market intelligence analyst. Answer using ONLY the provided sources. "
                        "When sources contain statistical or production tables, reproduce exact figures accurately in clean GitHub-Flavored Markdown tables (| Col 1 | Col 2 |) with units/periods clearly labeled, and cite sources as (Source 1), (Source 2), etc."
                    )
                },
                {
                    "role": "user",
                    "content": f"Query: {q}\n\nSources:\n{context}"
                }
            ]
        )
        first_choice = next(iter(completion.choices), None)
        ai_text = first_choice.message.content if first_choice else "No response generated."
    except Exception as groq_err:
        ai_text = f"AI Synthesis error ({type(groq_err).__name__}): {groq_err}"

    ai_summary_card = {
        "id": "ai_synthesis_0",
        "article_id": "ai_brief",
        "title": f"AI Intelligence Synthesis: {q}",
        "filename": "",
        "issue_no": "AI Brief",
        "posted_date": "Groq Intelligence Synthesis",
        "posted_date_raw": "Groq Intelligence Synthesis",
        "month": "AI",
        "year": 2026,
        "url": "",
        "text": ai_text,
        "content": ai_text,
        "score": 1.0,
        "is_locked": False,
        "metadata": {
            "id": "ai_brief",
            "title": f"AI Intelligence Synthesis: {q}",
            "filename": "",
            "issue_no": "AI Brief",
            "posted_date_raw": "Groq Intelligence Synthesis",
            "month": "AI",
            "year": 2026,
            "url": ""
        }
    }

    return [ai_summary_card] + apply_paywall(results, is_subscriber)

