import pandas as pd
import os
from app.search.chroma import get_chroma_client
from models.embeddings import get_embedding

def ingest_methanol_production_by_producer():

    # ----------------------------------------------------
    # 1. Load the Excel file (multi-year)
    # ----------------------------------------------------
    filepath = r"C:\Projects\chem-platform\backend\uploads\Russian Methanol\Production by Producer\Russian Methanol by Producer.xlsx"
    df = pd.read_excel(filepath, sheet_name="Sheet1")

    # ----------------------------------------------------
    # 2. Identify year blocks
    # ----------------------------------------------------
    year_markers = df[df.iloc[:,0].astype(str).str.contains("Russian Methanol Production", na=False)]
    marker_indices = list(year_markers.index)

    year_blocks = []
    for i, idx in enumerate(marker_indices):
        text = str(df.iloc[idx,0])
        year = int(text.split()[-1])

        start = idx + 2
        end = marker_indices[i+1] - 1 if i+1 < len(marker_indices) else len(df)

        year_blocks.append((year, start, end))

    # ----------------------------------------------------
    # 3. Connect to Chroma (REST v2)
    # ----------------------------------------------------
    client = get_chroma_client()

    collection = client.get_or_create_collection(
        name="russian_methanol_production_producer",
        tenant="default_tenant",
        database="default_database",
        metadata={"hnsw:space": "cosine"},
    )

    # ----------------------------------------------------
    # 4. Process each year block
    # ----------------------------------------------------
    months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]

    for year, start, end in year_blocks:

        block = df.iloc[start:end].reset_index(drop=True)

        block.columns = [
            "Producer", "Region",
            "Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec",
            "Total"
        ]

        for idx, row in block.iterrows():

            producer = str(row["Producer"]).strip()
            if producer.lower() == "total":
                continue

            region = str(row["Region"]).strip()

            # Monthly chunks
            for month in months:
                value = row[month]
                if pd.isna(value) or float(value) == 0.0:
                    continue

                chunk_text = f"{producer} methanol production in {month} {year}: {value:.3f} kt."

                metadata = {
                    "producer": producer,
                    "region": region,
                    "year": year,
                    "month": month,
                    "volume_kilotons": float(value),
                    "frequency": "monthly",
                }

                embedding = get_embedding(chunk_text)

                collection.add(
                    ids=[f"{producer}_{year}_{month}"],
                    embeddings=[embedding],
                    documents=[chunk_text],
                    metadatas=[metadata],
                )

                # --- Logging ---
                print(f"✓ Ingested {producer} {month} {year} → {value:.3f} kt")
                print(f"   Metadata: {metadata}")

            # Annual
