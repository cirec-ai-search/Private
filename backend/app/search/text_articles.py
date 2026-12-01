import csv
import io
from fastapi import APIRouter, Query, UploadFile, File, HTTPException
from typing import List, Optional
from pydantic import BaseModel

from app.search.chroma import get_chroma_client

router = APIRouter()

COLLECTION_NAME = "russian_methanol_production"
TEXT_COLLECTION_NAME = "methanol_text_articles"  # ✅ New target collection

# ----------------------------------------------------
# 📊 Pydantic Validation Schemas for Structured Ledger
# ----------------------------------------------------
class MethanolSearchResult(BaseModel):
    producer: str
    region: str
    year: int
    month: str
    volume_kilotons: float
    text: str
    score: float
    metric_type: str

class MethanolSearchResponse(BaseModel):
    query: str
    results: List[MethanolSearchResult]
    total: int

# ----------------------------------------------------
# 📄 Pydantic Validation Schemas for Text Articles
# ----------------------------------------------------
class TextArticleResult(BaseModel):
    source_file: str
    category: str
    content_type: str
    text: str
    score: float

class TextArticleResponse(BaseModel):
    query: str
    results: List[TextArticleResult]
    total: int


# ====================================================
# 🔍 ENDPOINT 1: Structured Ledger Matrix Search
# ====================================================
@router.get("/search", response_model=MethanolSearchResponse)
async def search_methanol(
    q: Optional[str] = Query(None, min_length=0),
    limit: int = Query(10, ge=1, le=150),
    producer: Optional[str] = Query(None),
    region: Optional[str] = Query(None),
    year: Optional[List[int]] = Query(None)
):
    client = get_chroma_client()

    try:
        collection = client.get_collection(COLLECTION_NAME)
    except Exception:
        collection = client.create_collection(name=COLLECTION_NAME)

    print("Collection count (Ledger):", collection.count())

    where = None

    if producer:
        where = {"producer": producer}
    elif region:
        where = {"region": region}
    elif year:
        where = {"year": {"$in": year}}

    if not q:
        results = collection.get(where=where)
        docs = results.get("documents", [])
        metas = results.get("metadatas", [])
        dists = [0.0] * len(docs)
    else:
        results = collection.query(
            query_texts=[q],
            n_results=limit,
            where=where,
            include=["documents", "metadatas", "distances"]
        )

        docs = results.get("documents", [[]])[0]
        metas = results.get("metadatas", [[]])[0]
        dists = results.get("distances", [[]])[0]

    filtered_output = []

    for doc, meta, dist in zip(docs, metas, dists):
        doc_str = str(doc or "")
        meta_dict = meta or {}
        
        meta_producer = str(meta_dict.get("producer", "")).lower()
        meta_region = str(meta_dict.get("region", "")).lower()
        
        if q:
            search_term = q.lower().strip()
            matches_producer = search_term in meta_producer
            matches_region = search_term in meta_region
            matches_text = search_term in doc_str.lower()
            
            if not (matches_producer or matches_region or matches_text):
                continue
                
        if producer and producer.lower() not in meta_producer:
            continue
        if region and region.lower() not in meta_region:
            continue
        if year and meta_dict.get("year") not in year:
            continue

        detected_type = "production"
        doc_lower = doc_str.lower()
        if "export" in doc_lower:
            detected_type = "export"
        elif "domestic" in doc_lower or "sales" in doc_lower:
            detected_type = "domestic"
        elif "inventory" in doc_lower or "captive" in doc_lower:
            detected_type = "inventory"

        metric_type = meta_dict.get("metric_type", detected_type)

        filtered_output.append(MethanolSearchResult(
            producer=meta_dict.get("producer", ""),
            region=meta_dict.get("region", ""),
            year=meta_dict.get("year", 0),
            month=meta_dict.get("month", ""),
            volume_kilotons=meta_dict.get("volume_kilotons", 0.0),
            text=doc_str,
            score=1 - dist,
            metric_type=str(metric_type)
        ))

    return MethanolSearchResponse(
        query=q or "metadata lookup",
        results=filtered_output,
        total=len(filtered_output)
    )


# ====================================================
# 📄 ENDPOINT 2: New Standalone Text Articles Search
# ====================================================
@router.get("/search/text-articles", response_model=TextArticleResponse)
async def search_unstructured_text_articles(
    q: str = Query(..., min_length=1, description="Semantic vector query string for articles search"),
    limit: int = Query(10, ge=1, le=50, description="Max number of textual results to return")
):
    """
    Executes a semantic vector query inside the separate unstructured text collection.
    Scans full matching reports across Sibur, Zapsibneftekhim, feedstocks, trade markets, etc.
    """
    client = get_chroma_client()
    
    try:
        collection = client.get_collection(TEXT_COLLECTION_NAME)
    except Exception:
        raise HTTPException(
            status_code=404, 
            detail=f"The text database collection '{TEXT_COLLECTION_NAME}' has not been initialized or is empty."
        )

    print("Collection count (Text Articles):", collection.count())

    # Execute vector distance query calculation loop directly within the ChromaDB engine
    results = collection.query(
        query_texts=[q],
        n_results=limit,
        include=["documents", "metadatas", "distances"]
    )

    # Safely unpack the single-query nested lists returned by ChromaDB
    docs = results.get("documents", [[]])[0] if results.get("documents") else []
    metas = results.get("metadatas", [[]])[0] if results.get("metadatas") else []
    dists = results.get("distances", [[]])[0] if results.get("distances") else []

    output = []
    for doc, meta, dist in zip(docs, metas, dists):
        meta_dict = meta or {}
        
        output.append(TextArticleResult(
            source_file=str(meta_dict.get("source_file", "Unknown_Source.txt")),
            category=str(meta_dict.get("category", "Uncategorized")),
            content_type=str(meta_dict.get("content_type", "text_article")),
            text=str(doc or ""),
            # Convert vector distance to similarity score
            score=float(1.0 - dist if dist is not None else 1.0)
        ))

    return TextArticleResponse(
        query=q,
        results=output,
        total=len(output)
    )


# ====================================================
# 📤 ENDPOINT 3: Structured Ledger Data Upload
# ====================================================
@router.post("/search/upload")
async def upload_structured_ledger(
    file: UploadFile = File(...),
    target_year: int = Query(2024)
):
    client = get_chroma_client()
    try:
        collection = client.get_collection(COLLECTION_NAME)
    except Exception:
        collection = client.create_collection(name=COLLECTION_NAME)

    contents = await file.read()
    buffer = io.StringIO(contents.decode("utf-8"))
    reader = csv.reader(buffer)

    metric_blocks = ["production", "export", "domestic", "inventory"]
    block_index = 0
    is_first_header = True
    records_added = 0

    for row in reader:
        if not row or len(row) < 3:
            continue

        if str(row).strip().lower().startswith("producer"):
            if not is_first_header:
                if block_index < len(metric_blocks) - 1:
                    block_index += 1
            is_first_header = False
            continue

        producer = str(row).strip()
        region = str(row).strip()

        if producer.lower() == "total" or not region:
            continue

        current_metric = metric_blocks[block_index]
        months = ["Jan", "Feb", "Mar", "Apr", "May", "June", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

        for idx, m_name in enumerate(months):
            try:
                vol = float(row[2 + idx])
            except (ValueError, IndexError):
                vol = 0.0

            doc_id = f"{producer.replace(' ', '_')}_{current_metric}_{target_year}_{m_name.lower()}"
            
            metadata = {
                "producer": producer,
                "region": region,
                "year": target_year,
                "month": m_name[:3],
                "metric_type": current_metric,
                "volume_kilotons": vol
            }

            collection.add(
                ids=[doc_id],
                documents=[f"{producer} operating within {region} reported {vol} kilotons for {m_name} ({current_metric})."],
                metadatas=[metadata]
            )
            records_added += 1

    return {
        "status": "success",
        "message": f"Successfully parsed stack matrices. Synchronized {records_added} vector slots."
    }
