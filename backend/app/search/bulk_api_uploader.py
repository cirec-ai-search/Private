import os
import time
import asyncio
import threading
from concurrent.futures import ThreadPoolExecutor
from tqdm import tqdm
import re
import unicodedata
import asyncpg

# 🔄 Configured Destinations matching your local environment parameters
ARTICLES_DIR = r"C:\Projects\chem-platform\backend\uploads\articles\cirec_net_export"
DB_URL = "postgresql://chemuser:Steph081006*@localhost:5434/chemdb"
MAX_WORKERS = 4

# 📂 Explicit tracking path to prevent any duplicate work
UPLOADED_INDEX = r"C:\Projects\chem-platform\backend\uploaded_index.txt"
index_lock = threading.Lock()

def load_index(path):
    if not os.path.exists(path):
        return set()
    with open(path, "r", encoding="utf-8") as f:
        return set(line.strip() for line in f)

def save_index(path, value):
    with index_lock:
        with open(path, "a", encoding="utf-8") as f:
            f.write(value + "\n")

def normalize_company_names(text: str) -> str:
    """Forces messy text casing modifications into standard uppercase fields."""
    if not text:
        return ""
    text = re.sub(re.compile(r'\bsibur\b', re.IGNORECASE), "SIBUR", text)
    text = re.sub(re.compile(r'\bmol\b', re.IGNORECASE), "MOL", text)
    return text

def slugify(text: str) -> str:
    """Generates a clean URL slug from the filename or text."""
    if not text:
        return ""
    text = unicodedata.normalize('NFKD', text).encode('ascii', 'ignore').decode('ascii')
    text = re.sub(r'[^\w\s-]', '', text).strip().lower()
    return re.sub(r'[-\s]+', '-', text)

async def upload_worker(file_path, uploaded_set, pool):
    filename = os.path.basename(file_path)
    
    if filename in uploaded_set:
        return True

    clean_title = os.path.splitext(filename)[0]
    slug = slugify(clean_title)

    try:
        with open(file_path, "r", encoding="utf-8") as f:
            content = f.read()
        content = normalize_company_names(content)
    except Exception as e:
        print(f"❌ Error reading {filename}: {e}")
        return False

    # Insert directly into your database tables via the connection pool
    async with pool.acquire() as conn:
        try:
            # Check if this article slug already exists inside your articles table
            exists = await conn.fetchval("SELECT id FROM articles WHERE slug = $1", slug)
            if exists:
                save_index(UPLOADED_INDEX, filename)
                return True

            # Insert raw record directly matching your verified table parameters
            await conn.execute(
                """
                INSERT INTO articles (title, slug, content, created_at, updated_at) 
                VALUES ($1, $2, $3, NOW(), NOW())
                """,
                clean_title, slug, content
            )
            save_index(UPLOADED_INDEX, filename)
            return True
        except Exception as e:
            # Fallback if your table schema contains alternate column variations
            try:
                await conn.execute(
                    """
                    INSERT INTO articles (title, slug, content) 
                    VALUES ($1, $2, $3)
                    """,
                    clean_title, slug, content
                )
                save_index(UPLOADED_INDEX, filename)
                return True
            except Exception as inner_err:
                print(f"❌ Failed to save {filename} to database: {inner_err}")
                return False

async def main():
    if not os.path.exists(ARTICLES_DIR):
        print(f"❌ Error: Articles folder path not found at {ARTICLES_DIR}")
        return

    print("📂 Loading index file records...")
    uploaded_set = load_index(UPLOADED_INDEX)

    all_files = [
        os.path.join(ARTICLES_DIR, f) 
        for f in os.listdir(ARTICLES_DIR) 
        if f.endswith('.txt')
    ]
    
    if not all_files:
        print("⚠️ No target .txt source files found.")
        return

    print(f"🔌 Opening database connection pool on port 5434...")
    pool = await asyncpg.create_pool(DB_URL, min_size=5, max_size=20)

    print(f"🚀 Found {len(all_files)} files. Running parallel direct data pipeline...")
    
    semaphore = asyncio.Semaphore(MAX_WORKERS * 4)
    
    async def managed_worker(fp):
        async with semaphore:
            return await upload_worker(fp, uploaded_set, pool)

    tasks = [managed_worker(fp) for fp in all_files]
    
    for f in tqdm(asyncio.as_completed(tasks), total=len(tasks), desc="Ingesting Articles"):
        await f

    await pool.close()
    print("✨ Finished! Direct database storage pipeline run completed successfully.")

if __name__ == "__main__":
    asyncio.run(main())

