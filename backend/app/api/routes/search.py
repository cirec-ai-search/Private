from fastapi import APIRouter, Query
from typing import List, Optional
from pydantic import BaseModel
from app.search.chroma import get_chroma_client

router = APIRouter()

COLLECTION_NAME = "chemical_articles"

class ArticleSearchResult(BaseModel):
    id: str
    title: str
    content: str
    source_file: str
    category: str
    confidence_score: float

class ArticleSearchResponse(BaseModel):
    query: str
    results: List[ArticleSearchResult]
    total: int

@router.get("/search", response_model=ArticleSearchResponse)
async def search_intelligence_articles(
    q: str = Query(..., min_length=1, description="The natural language question or keyword"),
    limit: int = Query(25, ge=1, le=50)
):
    client = get_chroma_client()
    
    try:
        collection = client.get_collection(COLLECTION_NAME)
    except Exception:
        return ArticleSearchResponse(query=q, results=[], total=0)

    # 1. Execute high-dimensional vector search query
    results = collection.query(
        query_texts=[q],
        n_results=limit,
        include=["documents", "metadatas", "distances"]
    )

    if not results or "ids" not in results or not results["ids"] or len(results["ids"]) == 0:
        return ArticleSearchResponse(query=q, results=[], total=0)

    # 🟢 CRITICAL UN-NESTING FIX: Extract index 0 elements to safely unwrap nested ChromaDB array structures
    ids = results["ids"][0] if (results.get("ids") and len(results["ids"]) > 0) else []
    documents = results["documents"][0] if (results.get("documents") and len(results["documents"]) > 0) else []
    metadatas = results["metadatas"][0] if (results.get("metadatas") and len(results["metadatas"]) > 0) else []
    distances = results["distances"][0] if (results.get("distances") and len(results["distances"]) > 0) else []

    filtered_output = []
    
    # 2. Iterate safely across the extracted flat lists
    for idx, doc_id in enumerate(ids):
        doc = documents[idx] if idx < len(documents) else ""
        meta = metadatas[idx] if idx < len(metadatas) else {}
        dist = distances[idx] if idx < len(distances) else 0.5
        
        meta_dict = meta or {}
        
        # Calculate human-readable confidence percentage from vector distance values
        confidence = float(max(0.0, min(100.0, (1.0 - float(dist)) * 100)))
        
        source_file = meta_dict.get("filename", "Unknown Source")
        title = meta_dict.get("title") or source_file.replace(".txt", "").replace("_", " ").replace("-", " ").title()
        
        month = meta_dict.get("month", "Archive")
        year = str(meta_dict.get("year", ""))
        category_label = f"{month} {year}".strip() or "Historic Archive"

        filtered_output.append(ArticleSearchResult(
            id=str(doc_id),
            title=str(title),
            content=str(doc),
            source_file=str(source_file),
            category=category_label,
            confidence_score=round(confidence, 2)
        ))

    return ArticleSearchResponse(
        query=q,
        results=filtered_output,
        total=len(filtered_output)
    )








    