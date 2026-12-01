import os
import sys
import pandas as pd
import chromadb
from tqdm import tqdm

EXCEL_PATH = r"C:\Projects\chem-platform\backend\uploads\russian_methanol\production_producer\producer_balance.xlsx"
COLLECTION_NAME = "russian_methanol_production"

MONTH_KEYS = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"]

def clean(val):
    if pd.isna(val) or val is None:
        return ""
    return str(val).strip()

def is_year_header(val: str) -> bool:
    return val.startswith("# ") and any(ch.isdigit() for ch in val)

def extract_year(val: str) -> int:
    digits = "".join(ch for ch in val if ch.isdigit())
    return int(digits) if digits else None

def run_ingestion():
    print(f"🔍 Loading Excel: {EXCEL_PATH}")

    if not os.path.exists(EXCEL_PATH):
        print("❌ File not found")
        sys.exit(1)

    # Load XLSX correctly (your file is a single-column vertical ledger)
    df = pd.read_excel(EXCEL_PATH, header=None, dtype=str)
    df = df.fillna("")

    client = chromadb.HttpClient(host="localhost", port=8002)

    try:
        client.delete_collection(COLLECTION_NAME)
        print("🗑️ Old collection removed")
    except:
        pass

    collection = client.create_collection(name=COLLECTION_NAME)

    records = []

    current_year = None
    i = 0
    n = len(df)

    while i < n:
        row0 = clean(df.iloc[i, 0])

        # Detect year header like "# 2026"
        if is_year_header(row0):
            current_year = extract_year(row0)
            i += 1
            continue

        # Detect producer name
        if row0 and row0.lower() not in [
            "producer","jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec","total"
        ]:
            producer = row0

            # Expect next row: "Production"
            i += 1
            if i >= n:
                break
            metric_row = clean(df.iloc[i, 0])
            if metric_row.lower() != "production":
                continue

            # Next 12 rows: Production months
            i += 1
            prod_values = []
            for m_idx in range(12):
                if i + m_idx >= n:
                    prod_values.append(0.0)
                    continue
                val = clean(df.iloc[i + m_idx, 0])
                try:
                    prod_values.append(float(val))
                except:
                    prod_values.append(0.0)
            i += 12

            # Next row: location
            location = clean(df.iloc[i, 0]) if i < n else ""
            i += 1

            # Next row: "Exports"
            exports_label = clean(df.iloc[i, 0]) if i < n else ""
            i += 1
            exports_values = []
            for m_idx in range(12):
                if i + m_idx >= n:
                    exports_values.append(0.0)
                    continue
                val = clean(df.iloc[i + m_idx, 0])
                try:
                    exports_values.append(float(val))
                except:
                    exports_values.append(0.0)
            i += 12

            # Next row: region
            region = clean(df.iloc[i, 0]) if i < n else ""
            i += 1

            # Next row: "Domestic Sales"
            dom_label = clean(df.iloc[i, 0]) if i < n else ""
            i += 1
            dom_values = []
            for m_idx in range(12):
                if i + m_idx >= n:
                    dom_values.append(0.0)
                    continue
                val = clean(df.iloc[i + m_idx, 0])
                try:
                    dom_values.append(float(val))
                except:
                    dom_values.append(0.0)
            i += 12

            # Next row: "Captive/Inventory"
            cap_label = clean(df.iloc[i, 0]) if i < n else ""
            i += 1
            cap_values = []
            for m_idx in range(12):
                if i + m_idx >= n:
                    cap_values.append(0.0)
                    continue
                val = clean(df.iloc[i + m_idx, 0])
                try:
                    cap_values.append(float(val))
                except:
                    cap_values.append(0.0)
            i += 12

            # Build records for all four metrics
            safe_producer = producer.lower().replace(" ", "-")

            for m_idx, m_name in enumerate(MONTH_KEYS):
                # Production
                records.append({
                    "id": f"{safe_producer}-production-{m_name}-{current_year}",
                    "document": f"{producer} in {location} ({region}) logged Production of {prod_values[m_idx]} kt for {m_name} {current_year}.",
                    "metadata": {
                        "producer": producer.lower(),
                        "location": location,
                        "region": region,
                        "year": current_year,
                        "month": m_name,
                        "volume_kilotons": prod_values[m_idx],
                        "metric_type": "Production"
                    }
                })
                # Exports
                records.append({
                    "id": f"{safe_producer}-exports-{m_name}-{current_year}",
                    "document": f"{producer} in {location} ({region}) logged Exports of {exports_values[m_idx]} kt for {m_name} {current_year}.",
                    "metadata": {
                        "producer": producer.lower(),
                        "location": location,
                        "region": region,
                        "year": current_year,
                        "month": m_name,
                        "volume_kilotons": exports_values[m_idx],
                        "metric_type": "Exports"
                    }
                })
                # Domestic Sales
                records.append({
                    "id": f"{safe_producer}-domestic-{m_name}-{current_year}",
                    "document": f"{producer} in {location} ({region}) logged Domestic Sales of {dom_values[m_idx]} kt for {m_name} {current_year}.",
                    "metadata": {
                        "producer": producer.lower(),
                        "location": location,
                        "region": region,
                        "year": current_year,
                        "month": m_name,
                        "volume_kilotons": dom_values[m_idx],
                        "metric_type": "Domestic Sales"
                    }
                })
                # Captive / Inventory
                records.append({
                    "id": f"{safe_producer}-captive-{m_name}-{current_year}",
                    "document": f"{producer} in {location} ({region}) logged Captive/Inventory of {cap_values[m_idx]} kt for {m_name} {current_year}.",
                    "metadata": {
                        "producer": producer.lower(),
                        "location": location,
                        "region": region,
                        "year": current_year,
                        "month": m_name,
                        "volume_kilotons": cap_values[m_idx],
                        "metric_type": "Captive / Inventory"
                    }
                })

        else:
            i += 1

    print(f"🚀 Parsed {len(records)} records. Uploading…")

    for r in tqdm(records, desc="Uploading"):
        collection.add(
            documents=[r["document"]],
            metadatas=[r["metadata"]],
            ids=[r["id"]]
        )

    print("🎉 Upload complete — multi‑year, all metrics, all producers.")

if __name__ == "__main__":
    run_ingestion()






















    