import os
import csv
import asyncio
import asyncpg
from datetime import datetime
from tqdm import tqdm

DB_URL = "postgresql://chemuser:Steph081006*@localhost:5434/chemdb"
INPUT_CSV = r"C:\Projects\chem-platform\backend\true_publication_dates.csv"

def slugify(text: str) -> str:
    """Replicates your application's precise URL slug generation method."""
    if not text:
        return ""
    import unicodedata
    import re
    text = unicodedata.normalize('NFKD', text).encode('ascii', 'ignore').decode('ascii')
    text = re.sub(r'[^\w\s-]', '', text).strip().lower()
    return re.sub(r'[-\s]+', '-', text)

def parse_to_native_datetime(raw_date_str: str):
    """
    Strictly forces raw spreadsheet string fragments into native Python 
    datetime objects to completely satisfy asyncpg type validation.
    """
    if not raw_date_str or raw_date_str.lower() == "unknown":
        return None
        
    # Clean out hidden layout artifacts
    clean = raw_date_str.strip().replace("\ufeff", "").replace('"', "").replace("'", "")
    
    try:
        # If it's just a year string like '2014'
        if len(clean) == 4 and clean.isdigit():
            return datetime(int(clean), 1, 1, 0, 0, 0)
            
        # If it's a full standard date signature 'YYYY-MM-DD'
        if len(clean) >= 10:
            date_part = clean[:10] # Extract only the YYYY-MM-DD segment
            return datetime.strptime(date_part, "%Y-%m-%d")
    except Exception:
        pass
    return None

async def main():
    if not os.path.exists(INPUT_CSV):
        print(f"❌ Error: Could not locate your spreadsheet at {INPUT_CSV}")
        return

    print("🔌 Establishing database connection pool...")
    try:
        conn = await asyncpg.connect(DB_URL)
    except Exception as e:
        print(f"❌ Connection failed: {e}")
        return

    print("📂 Loading date parameters from spreadsheet...")
    updates_to_process = []

    with open(INPUT_CSV, mode="r", encoding="utf-8") as f:
        reader = csv.reader(f)
        next(reader)  # Skip header row

        for row in reader:
            if len(row) < 2:
                continue

            # ✅ De-coupled explicit array tracking index lookups
            filename = row[0].strip()
            raw_date = row[1].strip()

            # ✅ Convert directly to an authentic native datetime object here
            native_dt = parse_to_native_datetime(raw_date)
            if not native_dt:
                continue

            base_name = os.path.splitext(filename)[0]

            # Generate target lookups matching database column properties
            full_slug = slugify(base_name)
            parts = base_name.split('_', 1)
            suffix_only = parts[1] if (len(parts) > 1) else base_name
            suffix_slug = slugify(suffix_only)

            updates_to_process.append((native_dt, full_slug, suffix_slug, base_name))

    if not updates_to_process:
        print("⚠️ No valid date signatures discovered inside the spreadsheet.")
        await conn.close()
        return

    print(f"🚀 Updating {len(updates_to_process)} records in local PostgreSQL schema...")

    # Process modifications using an explicit sequential transaction block
    async with conn.transaction():
        for native_dt, full_slug, suffix_slug, base_name in tqdm(updates_to_process, desc="Updating DB Rows"):
            # ✅ native_dt is passed directly as a real Python datetime instance object
            await conn.execute(
                """
                UPDATE articles
                SET created_at = $1,
                    updated_at = $1
                WHERE slug = $2 OR slug = $3 OR title = $4
                """,
                native_dt, full_slug, suffix_slug, base_name
            )

    print("\n✨ Success! All articles successfully updated with their true publication dates.")
    await conn.close()

if __name__ == "__main__":
    asyncio.run(main())
