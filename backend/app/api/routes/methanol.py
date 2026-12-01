print("🔥 LOADING METHANOL ROUTER FILE")

import os
import logging
import re
from typing import List, Optional
from fastapi import APIRouter, Query
import chromadb
from test_methanol_parser import parse_workbook

router = APIRouter()

# --- IMPROVED CHROMA STARTUP & CONNECTION ---
collection = None
try:
    print("🔥 Connecting to Chroma at local persistent store")
    
    CHROMA_DATA_DIR = os.path.abspath(
        os.path.join(
            os.path.dirname(__file__),
            "..",
            "..",
            "..",
            "chroma_db"
        )
    )
    
    print("🔥 Persistent DB:", CHROMA_DATA_DIR)
    
    client = chromadb.PersistentClient(
        path=CHROMA_DATA_DIR
    )
    
    collection = client.get_collection(
        "russian_methanol_production"
    )
    
    print(f"🔥 Chroma connected. Collection count: {collection.count()}")
    
except Exception as e:
    print("🔥 CHROMA INIT ERROR:", e)
    collection = None


# --- ENDPOINTS ---

@router.get("/preview")
def preview_methanol():
    """Bypasses ChromaDB to directly view the raw excel parsed records."""
    filepath = (
        r"C:\Projects\chem-platform\backend\uploads"
        r"\russian_methanol\production_producer"
        r"\producer_data.xlsx"
    )
    try:
        records = parse_workbook(filepath)
        return {
            "count": len(records),
            "records": records[:100]
        }
    except Exception as e:
        logging.error("Preview calculation failed: %s", e)
        return {"error": str(e), "count": 0, "records": []}


@router.get("/debug")
async def debug_collection():
    if collection is None:
        return {"error": "ChromaDB collection not initialized"}
    try:
        results = collection.get(
            include=["metadatas"]
        )
        return results
    except Exception as e:
        return {"error": str(e)}


# --- NEW COLLECTION COUNT ENDPOINT ---
@router.get("/collection_count")
def collection_count():
    if collection is None:
        return {"error": "ChromaDB collection not initialized"}
    try:
        return {
            "collection": "russian_methanol_production",
            "count": collection.count()
        }
    except Exception as e:
        return {"error": str(e)}


@router.get("/search")
async def search_methanol(
    producer: Optional[str] = Query(None),
    year: Optional[int] = Query(None),
    limit: int = Query(250)
):
    print("🔥 Methanol balance matrix endpoint called")

    if collection is None:
        return {"query": producer, "year": year, "results": [], "total": 0}

    try:
        # Fetch wide to pull all candidate rows for the filter loop
        results = collection.get(
            limit=10000,
            include=["documents", "metadatas"]
        )
        ids = results.get("ids", [])
        documents = results.get("documents", [])
        metadatas = results.get("metadatas", [])

        # Track consolidated data using a monthly map dictionary
        merged_map = {}
        search_target = producer.strip().lower() if producer else None

        for doc_id, doc, meta in zip(ids, documents, metadatas):
            if not meta:
                continue

            meta_year = int(meta.get("year", 2026))
            if year is not None and meta_year != year:
                continue

            p_name_raw = str(meta.get("producer", "")).strip()
            p_name_lower = p_name_raw.lower()

            if "nan" in p_name_lower or "producer" in p_name_lower or not p_name_lower:
                continue

            # Case-insensitive substring match safe guard
            if search_target and search_target not in p_name_lower:
                continue

            month_clean = str(meta.get("month", "Jan")).strip()
            
            # Extract initial metric values from metadata
            prod_val = float(meta.get("production", 0.0))
            exp_val = float(meta.get("exports", 0.0))
            sales_val = float(meta.get("domestic_sales", 0.0))
            bal_val = float(meta.get("product_balance", 0.0))

            # 🎯 FALLBACK: If numbers are zero, extract them dynamically from the text string sentence
            doc_str = str(doc)
            if prod_val == 0.0 and exp_val == 0.0 and sales_val == 0.0 and bal_val == 0.0:
                match_val = re.search(r"logged\s+(Production|Exports|Domestic\s+Sales|Product\s+Balance)\s+of\s+([-\d.]+)\s+kt", doc_str, re.IGNORECASE)
                if match_val:
                    metric_type = match_val.group(1).lower()
                    extracted_num = float(match_val.group(2))
                    
                    if "production" in metric_type:
                        prod_val = extracted_num
                    elif "export" in metric_type:
                        exp_val = extracted_num
                    elif "domestic" in metric_type or "sales" in metric_type:
                        sales_val = extracted_num
                    elif "balance" in metric_type:
                        bal_val = extracted_num

            # Unique tracking key per producer, year, and month
            group_key = f"{p_name_lower}_{meta_year}_{month_clean}"

            if group_key not in merged_map:
                merged_map[group_key] = {
                    "id": doc_id,
                    "text": doc_str,
                    "producer": p_name_raw,
                    "region": str(meta.get("region", "Russian Federation")).strip(),
                    "year": meta_year,
                    "month": month_clean,
                    "production": prod_val,
                    "exports": exp_val,
                    "domestic_sales": sales_val,
                    "product_balance": bal_val,
                    "frequency": "monthly"
                }
            else:
                # Aggregate/layer multi-line metric blocks together cleanly
                if prod_val > 0: merged_map[group_key]["production"] = prod_val
                if exp_val > 0: merged_map[group_key]["exports"] = exp_val
                if sales_val > 0: merged_map[group_key]["domestic_sales"] = sales_val
                if bal_val != 0: merged_map[group_key]["product_balance"] = bal_val

        formatted_results = list(merged_map.values())

        # Sort the output chronologically
        months_order = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]
        formatted_results.sort(key=lambda x: (x["year"], months_order.index(x["month"]) if x["month"] in months_order else 0))

        if len(formatted_results) > int(limit) and not producer:
            formatted_results = formatted_results[:int(limit)]

        print(f"🔥 Balanced Response Matrix: Returned {len(formatted_results)} rows for query '{producer}'")

        return {
            "query": producer,
            "year": year,
            "results": formatted_results,
            "total": len(formatted_results)
        }

    except Exception as e:
        logging.error("Balance matrix processing failure: %s", e)
        return {
            "query": producer,
            "year": year,
            "results": [],
            "total": 0,
            "error": str(e)
        }


















