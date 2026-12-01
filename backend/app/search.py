import re
import csv
import os
from typing import List, Dict, Any

# Target mapping config path to pull historical timelines
MANIFEST_PATH = r"C:\Projects\chem-platform\backend\app\article_manifest.csv"

# Pre-load the manifest dictionary once into memory at startup
manifest_lookup = {}
if os.path.exists(MANIFEST_PATH):
    try:
        with open(MANIFEST_PATH, mode='r', encoding='utf-8-sig') as f:
            reader = csv.DictReader(f)
            for row in reader:
                # Extracted uniformly across possible column structures
                art_no = next((row[k] for k in row if k.lower().strip() in ['article_no', 'article_number', 'id', 'articleno']), None)
                month_val = next((row[k] for k in row if k.lower().strip() in ['month', 'mnth', 'posted_month']), "")
                year_val = next((row[k] for k in row if k.lower().strip() in ['year', 'yr', 'posted_year']), "")
                
                if art_no:
                    manifest_lookup[str(art_no).strip()] = {
                        "month": str(month_val).strip(),
                        "year": str(year_val).strip()
                    }
        print(f"📊 Successfully matched {len(manifest_lookup)} master timeline tracks from CSV.")
    except Exception as e:
        print(f"⚠️ Error loading article_manifest.csv layout keys: {e}")


def format_search_results(results: Any) -> List[Dict[str, Any]]:
    """
    Unified result formatter that hooks directly into your Chroma query results
    and dynamically appends structural date tracks.
    """
    if not results or "ids" not in results or not results["ids"]:
        return []

    ids = results["ids"][0] if (results.get("ids") and len(results["ids"]) > 0) else []
    documents = results["documents"][0] if (results.get("documents") and len(results["documents"]) > 0) else []
    metadatas = results["metadatas"][0] if (results.get("metadatas") and len(results["metadatas"]) > 0) else []
    distances = results["distances"][0] if (results.get("distances") and len(results["distances"]) > 0) else []

    filtered_output = []
    
    for i in range(len(ids)):
        doc_id = ids[i]
        doc = documents[i] if i < len(documents) else ""
        meta = metadatas[i] if i < len(metadatas) else {}
        dist = distances[i] if i < len(distances) else 0.5
        
        meta_dict = meta or {}
        confidence = float(max(0.0, min(100.0, (1.0 - float(dist)) * 100)))
        source_file = meta_dict.get("filename", "Unknown Source")
        
        raw_title = meta_dict.get("title") or source_file.replace(".txt", "").replace("_", " ").replace("-", " ").title()
        
        # 🎯 TRACKING MATCH: Extracts numbers like '19204', '16378', '3110' directly from the titles on your screen
        title_id_match = re.match(r"^(\d+)", raw_title.strip())
        lookup_key = title_id_match.group(1) if title_id_match else str(meta_dict.get("article_number") or "").strip()

        # Initialize tracking variable slots
        month_val = meta_dict.get("month", "").strip()
        year_val = str(meta_dict.get("year", "")).strip()

        # 🎯 THE DATE MERGE STEP: Correlate with the loaded manifest CSV records
        if not month_val and not year_val and lookup_key in manifest_lookup:
            month_val = manifest_lookup[lookup_key]["month"]
            year_val = manifest_lookup[lookup_key]["year"]

        category_label = f"{month_val} {year_val}".strip() if (month_val or year_val) else str(meta_dict.get("category", "Chemicals"))

        # Formats parameters to perfectly handshake with your Next.js page.tsx schema configurations
        filtered_output.append({
            "id": str(doc_id),
            "title": str(raw_title),
            "content": str(doc),
            "source_file": str(source_file),
            "category": category_label,
            "confidence_score": round(confidence, 2),
            "issueNo": str(meta_dict.get("issue_no") or meta_dict.get("issueNo") or "N/A"),
            "postedDateRaw": str(meta_dict.get("posted_date") or meta_dict.get("posted_date_raw") or "Historic Archive"),
            # Injecting explicit date fields straight to the front door array maps
            "month": month_val,
            "year": year_val
        })

    return filtered_output
