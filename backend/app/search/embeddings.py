import logging
from typing import List

from sentence_transformers import SentenceTransformer

from app.search.chroma import get_chroma_client

logger = logging.getLogger("rag.pipeline")

# Load embedding model once at module import
_model = SentenceTransformer("all-MiniLM-L6-v2")


def get_embedding(text: str) -> List"""Return embedding vector for given text."""
    return _model.encode(text).tolist()


def chunk_text(text: str, size: int = 500) -> List"""Split text into chunks of given size (approx by word count)."""
    words = text.split()
    chunks: List[str] = []
    current: List[str] = []

    for w in words:
        current.append(w)

        if len(current) >= size:
            chunks.append(" ".join(current))
            current = []

    if current:
        chunks.append(" ".join(current))

    return chunks


def _get_or_create_collection():
    """
    Get the main semantic article collection.

    We now use the existing populated production collection:
    chemical_articles
    """

    client = get_chroma_client()

    name = "chemical_articles"

    try:
        collection = client.get_collection(name)
        logger.info("[Chroma] Using existing collection '%s'", name)
        return collection

    except Exception as e:
        logger.error(
            "[Chroma] Collection '%s' not found: %s",
            name,
            e
        )
        raise


def index_article_chunks(
    article_id,
    title,
    content,
    summary,
    category,
    slug,
):
    """Index article content into Chroma collection as embedded chunks."""

    logger.info(
        "[Chroma] Indexing article_id=%s slug=%s title='%s'",
        article_id,
        slug,
        title,
    )

    collection = _get_or_create_collection()

    chunks = chunk_text(content)

    for i, chunk in enumerate(chunks):
        chunk_id = f"{article_id}-{slug}-{i}"

        embedding = get_embedding(chunk)

        collection.add(
            documents=[chunk],
            metadatas=[{
                "article_id": article_id,
                "title": title,
                "summary": summary,
                "category": category,
                "slug": slug,
                "chunk_index": i,
            }],
            ids=[chunk_id],
            embeddings=[embedding],
        )

    logger.info(
        "[Chroma] Indexed %d chunk(s) for article_id=%s slug=%s",
        len(chunks),
        article_id,
        slug,
    )


def delete_article_chunks(article_id):
    """Delete all chunks for a given article ID."""

    logger.info(
        "[Chroma] Deleting chunks for article_id=%s",
        article_id,
    )

    collection = _get_or_create_collection()

    collection.delete(
        where={"article_id": article_id}
    )


def semantic_search(query: str, limit: int = 10):
    """Perform semantic search against Chroma collection."""

    logger.info(
        "[DEBUG] semantic_search called with query='%s'",
        query,
    )

    collection = _get_or_create_collection()

    embedding = get_embedding(query)

    results = collection.query(
        query_embeddings=[embedding],
        n_results=limit,
        include=[
            "documents",
            "metadatas",
            "distances",
        ],
    )

    output = []

    docs = results.get("documents", [[]])[0]
    metas = results.get("metadatas", [[]])[0]
    distances = results.get("distances", [[]])[0]

    for doc, meta, distance in zip(
        docs,
        metas,
        distances,
    ):
        output.append({
            "article_id": meta.get("article_id"),
            "title": meta.get("title", ""),
            "slug": meta.get(
                "slug",
                str(meta.get("article_id", "")),
            ),
            "summary": meta.get("summary", ""),
            "category": meta.get("category", ""),
            "score": round(1 - float(distance), 4),
            "content": doc,
        })

    logger.info(
        "[Chroma] semantic_search query='%s' -> %d result(s)",
        query,
        len(output),
    )

    return output