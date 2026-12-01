import os
import re
import asyncio
import csv
import asyncpg
from tqdm import tqdm

# Database path matching your configurations
DB_URL = "postgresql://chemuser:Steph081006*@localhost:5434/chemdb"
OUTPUT_CSV = r"C:\Projects\chem-platform\backend\articles_extracted_dates.csv"

# Comprehensive regex patterns to catch standard HTML and text date variants
DATE_PATTERNS = [
    # Match structural patterns like Jan 15, 2014 or January 15, 2014
    r'\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2},?\s+\d{4}\b',
    # Match standard numeric layouts like 15.01.2014 or 15/01/2014
    r'\b\d{1,2}[./-]\d{1,2}[./-]\d{4}\b',
    # ISO-like date string formats: 2014-01-15
    r'\b\d{4}-\d{1,2}-\d{1,2}\b',
    # Fallback to isolate a freestanding historical 4-digit year block (1990-2026)
    r'\b(19\d{2}|20[0-2]\d)\b'
]

def extract_date_from_text(text: str) -> str:
    """Scans raw content fields to extract the earliest text date signature."""
    if not text:
        return "Unknown"
    
    # Clean out structural HTML tags temporarily to isolate raw visual strings
    clean_text = re.sub(r'<[^>]+>', ' ', text)
    
    for pattern in DATE_PATTERNS:
        match = re.search(pattern, clean_text, re.IGNORECASE)
        if match:
            return match.group(0).strip()
            
    return "Unknown"

async def main():
    print("🔌 Opening direct connection to port 5434...")
    try:
        conn = await asyncpg.connect(DB_URL)
    except Exception as e:
        print(f"❌ Connection failed: {e}")
        return

    print("🔍 Querying records from the articles database table...")
    records = await conn.fetch("SELECT id, title, slug, content FROM articles;")
    
    if not records:
        print("⚠️ No records found in your database table. Run your ingest pipeline first.")
        await conn.close()
        return

    print(f"🚀 Parsing dates inside {len(records)} records. Generating extraction file...")
    
    # Compile extracted elements safely into a local CSV spreadsheet file
    try:
        with open(OUTPUT_CSV, mode="w", encoding="utf-8", newline="") as f:
            writer = csv.writer(f)
            # Define spreadsheet structural row headers
            writer.writerow(["Article ID", "Title", "Slug", "Extracted Date Signature"])
            
            for row in tqdm(records, desc="Extracting Dates"):
                raw_content = row["content"]
                found_date = extract_date_from_text(raw_content)
                
                writer.writerow([
                    row["id"],
                    row["title"],
                    row["slug"],
                    found_date
                ])
                
        print(f"\n✨ Success! Extraction complete without developer dependencies.")
        print(f"📂 Spreadsheet file saved securely at: {OUTPUT_CSV}")
        
    except Exception as e:
        print(f"❌ Failed to build extraction file: {e}")
    finally:
        await conn.close()

if __name__ == "__main__":
    asyncio.run(main())
