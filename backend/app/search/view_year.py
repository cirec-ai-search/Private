import sys
import pandas as pd
import chromadb

COLLECTION_NAME = "russian_methanol_production"

def display_entire_year(target_year: int):
    # Connect to ChromaDB
    chroma_client = chromadb.HttpClient(host="localhost", port=8002)
    
    try:
        collection = chroma_client.get_collection(name=COLLECTION_NAME)
    except Exception:
        print(f"❌ Error: Collection '{COLLECTION_NAME}' not found.")
        return

    print(f"📊 Fetching all producer ledger profiles for the year: {target_year}...")

    # Query using metadata filtering to isolate the target year
    # We set limit to 10000 to ensure we pull all rows at once
    results = collection.get(
        where={"year": target_year},
        limit=10000
    )

    if not results or not results["metadatas"]:
        print(f"ℹ️ No database records found matching the year {target_year}.")
        return

    # Flatten the database metadata objects into a standard list
    records = []
    for meta in results["metadatas"]:
        records.append({
            "Producer": meta.get("producer"),
            "Region/City": meta.get("region"),
            "Metric": meta.get("metric_type"),
            "Month": meta.get("month"),
            "Volume (kt)": meta.get("volume_kilotons")
        })

    # Convert to a DataFrame for clean restructuring
    df = pd.DataFrame(records)

    # Reorder months logically so they don't print alphabetically
    month_order = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    df["Month"] = pd.Categorical(df["Month"], categories=month_order, ordered=True)

    # Pivot the data so months stretch horizontally as columns (matching Excel!)
    pivot_df = df.pivot_table(
        index=["Producer", "Region/City", "Metric"],
        columns="Month",
        values="Volume (kt)",
        aggfunc="sum",
        observed=False
    ).fillna(0.0)

    # Print the full page matrix directly to your terminal
    pd.set_option('display.max_columns', None)
    pd.set_option('display.width', 1000)
    
    print("\n" + "="*80)
    print(f"   📅 MASTER PRODUCTION LEDGER OVERVIEW — {target_year}")
    print("="*80)
    print(pivot_df)
    print("="*80 + "\n")

if __name__ == "__main__":
    # You can pass the year as an argument or change this number here
    year_to_query = 2025
    if len(sys.argv) > 1 and sys.argv[1].isdigit():
        year_to_query = int(sys.argv[1])
        
    display_entire_year(year_to_query)





