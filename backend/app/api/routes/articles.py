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

DB_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://chemuser:Steph081006*@127.0.0.1:5434/chemdb",
).replace("+asyncpg", "")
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
    authorization: Optional[str],
) -> bool:
    if sub_id and exp and sig:
        if exp > int(time.time()):
            payload = f"{sub_id}:{exp}".encode("utf-8")
            expected = hmac.new(
                CIREC_SSO_SECRET.encode("utf-8"), payload, hashlib.sha256
            ).hexdigest()
            if hmac.compare_digest(expected, sig):
                return True

    if authorization and authorization.lower().startswith("bearer "):
        parts = authorization.split(" ", 1)
        token = parts.pop().strip() if len(parts) > 1 else ""
        if token and token not in ("null", "undefined"):
            return True

    return False


def make_two_line_teaser(text: str, max_chars: int = 260) -> str:
    prose_lines = [
        line.strip()
        for line in (text or "").splitlines()
        if line.strip()
        and "|" not in line
        and not set(line.strip()).issubset({"-", "+", "=", " "})
        and not line.strip().lower().startswith("(unit-")
    ]
    clean = " ".join(" ".join(prose_lines).split())
    if not clean:
        clean = "Full statistical data tables and regional production figures are available to CIREC subscribers."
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
            teaser = make_two_line_teaser(item.get("text", ""), max_chars=260)
            item["text"] = teaser
            item["content"] = teaser
            item["is_locked"] = True
    return items

@router.post("/ingest")
async def ingest_new_articles(
    articles: list[NewArticlePayload] = Body(...),
    x_ingest_secret: Optional[str] = Header(None),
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

                await cur.execute(
                    """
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
                    """,
                    (
                        chunk_uid,
                        clean_id,
                        clean_title,
                        art.filename.strip(),
                        art.issue_no.strip(),
                        art.posted_date_raw.strip(),
                        art.month.strip(),
                        art.year,
                        clean_url,
                        clean_body,
                        vec,
                    ),
                )
        await conn.commit()

    return {"status": "ok", "ingested": len(articles)}


@router.get("/latest")
async def get_latest_headlines(limit: int = Query(12, ge=1, le=30)):
    async with await psycopg.AsyncConnection.connect(DB_URL) as conn:
        async with conn.cursor() as cur:
            await cur.execute(
                """
                SELECT chunk_uid, title, issue_no, posted_date_raw, year
                FROM public.article_chunks
                WHERE year > 0
                ORDER BY year DESC, id DESC
                LIMIT %s;
                """,
                (limit,),
            )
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
    limit: int = Query(25, ge=1, le=50),
    ai_limit: int = Query(5, ge=1, le=8),
    article_ids: Optional[str] = Query(None),
    sub_id: Optional[str] = Query(None),
    exp: Optional[int] = Query(None),
    sig: Optional[str] = Query(None),
    authorization: Optional[str] = Header(None),
):
    is_subscriber = verify_subscriber_access(sub_id, exp, sig, authorization)
    query_vec = embed_model.encode(q.strip(), normalize_embeddings=True).tolist()
    year_clause = "AND year = %s" if year and year > 0 else ""
    fetch_limit = max(limit * 2, 45)

    async with await psycopg.AsyncConnection.connect(DB_URL) as conn:
        await register_vector_async(conn)
        async with conn.cursor() as cur:
            if mode == "semantic":
                params = (
                    [query_vec]
                    + ([year] if year and year > 0 else [])
                    + [query_vec, fetch_limit]
                )
                await cur.execute(
                    f"""
                    SELECT chunk_uid, content, 1 - (embedding <=> %s::vector) AS score,
                           article_id, title, filename, issue_no, posted_date_raw, month, year, url
                    FROM public.article_chunks
                    WHERE 1=1 {year_clause}
                    ORDER BY embedding <=> %s::vector
                    LIMIT %s;
                    """,
                    params,
                )
            else:
                y_param = [year] if year and year > 0 else []
                params = (
                    [query_vec]
                    + y_param
                    + [query_vec]
                    + [q.strip(), q.strip()]
                    + y_param
                    + [fetch_limit]
                )
                await cur.execute(
                    f"""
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
                    """,
                    params,
                )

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
        }
        for (
            chunk_uid,
            content,
            score,
            article_id,
            title,
            filename,
            issue_no,
            posted_date_raw,
            month,
            year_val,
            url,
        ) in rows
    ]

    # Sort newest issues first so 'All Years' puts recent intelligence at the top
    raw_results.sort(
        key=lambda r: (
            int(r["year"]) if str(r.get("year") or "").isdigit() else 0,
            int(r["issue_no"]) if str(r.get("issue_no") or "").isdigit() else 0,
        ),
        reverse=True,
    )

    # Deduplicate multiple chunks belonging to the same article_id
    # Deduplicate multiple chunks sharing the same issue_no + title
    seen_keys = set()
    unique_results = []
    for r in raw_results:
        dedup_key = (
            str(r.get("issue_no") or "").strip(),
            " ".join(str(r.get("title") or "").lower().split()),
        )
        if dedup_key not in seen_keys:
            seen_keys.add(dedup_key)
            unique_results.append(r)

    raw_results = unique_results[:limit]

    # Generate Groq AI Brief BEFORE truncating article content for the paywall
    ai_brief_card = None
    if mode == "ai" and raw_results:
        if article_ids and is_subscriber:
            wanted = {aid.strip() for aid in article_ids.split(",") if aid.strip()}
            selected_pool = [
                r
                for r in raw_results
                if str(r["id"]) in wanted or str(r["article_id"]) in wanted
            ][:ai_limit]
        else:
            cap = ai_limit if is_subscriber else 3
            selected_pool = raw_results[:cap]

        context_blocks = []
        for idx, item in enumerate(selected_pool, start=1):
            excerpt = (item.get("content") or "")[:1400].strip()
            context_blocks.append(
                f"Source ({idx}) | Issue #{item.get('issue_no')} ({item.get('posted_date_raw')}) | {item.get('title')}\n{excerpt}"
            )
        context_str = "\n\n---\n\n".join(context_blocks)

        if is_subscriber:
            sys_prompt = (
                "You are a senior petrochemical analyst at CIREC. Synthesize ONLY the provided report excerpts.\n"
                "Rules:\n"
                "1. Cite every claim using the exact format [Source 1] or [Source 2] placed immediately after the sentence's period (e.g., '...declined in 2026. [Source 1]').\n"
                "2. Include a clean Markdown table when comparing production, capacity, or trade figures.\n"
                "3. Keep total length under 280 words."
            )
        else:
            sys_prompt = (
                "You are a senior petrochemical analyst at CIREC providing a preview summary.\n"
                "Rules:\n"
                "1. Summarize key market trends in 2 short paragraphs (under 130 words).\n"
                "2. Cite reports using the exact format [Source 1] or [Source 2] placed immediately after the sentence's period (e.g., '...declined in 2026. [Source 1]').\n"
                "3. Do NOT include Markdown data tables or detailed company tonnage figures; "
                "note that full statistical tables are unlocked for CIREC subscribers."
            )


        try:
            models_resp = await groq_client.models.list()
            all_models = [m.id for m in (models_resp.data or [])]
            print(f"🤖 Active Groq models on this key: {all_models}")

            # Filter out audio/TTS/guard models
            chat_models = [
                mid for mid in all_models
                if not any(bad in mid.lower() for bad in ("whisper", "orpheus", "guard", "tts"))
            ]

            ai_markdown = ""
            last_err = None
            for candidate_model in chat_models:
                try:
                    chat_resp = await groq_client.chat.completions.create(
                        model=candidate_model,
                        temperature=0.2,
                        max_tokens=700 if is_subscriber else 400,
                        messages=[
                            {"role": "system", "content": sys_prompt},
                            {"role": "user", "content": f"Query: {q.strip()}\n\nReports:\n{context_str}"},
                        ],
                    )
                    first_choice = next(iter(chat_resp.choices), None)
                    text_out = (first_choice.message.content if first_choice else "") or ""
                    if text_out.strip():
                        ai_markdown = text_out
                        print(f"✅ Synthesized using Groq model: {candidate_model}")
                        break
                except Exception as model_err:
                    last_err = model_err
                    continue

            if not ai_markdown:
                raise last_err or RuntimeError("No active Groq text model returned content.")

        except Exception as groq_err:
            print(f"❌ Groq synthesis error: {groq_err}")
            ai_markdown = (
                f"**Synthesis unavailable:** {type(groq_err).__name__} — {groq_err}"
            )

        ai_brief_card = {
            "id": "ai_synthesis_0",
            "article_id": "ai_synthesis_0",
            "title": f"AI Intelligence Brief ({len(selected_pool)} issues)",
            "content": ai_markdown,
            "text": ai_markdown,
            "is_locked": not is_subscriber,
        }

    # Apply paywall truncation to archive articles for non-subscribers
    protected_results = apply_paywall(raw_results, is_subscriber)

    if ai_brief_card:
        protected_results.insert(0, ai_brief_card)

    return {
        "query": q,
        "mode": mode,
        "is_subscriber": is_subscriber,
        "total": len(protected_results),
        "results": protected_results,
    }

