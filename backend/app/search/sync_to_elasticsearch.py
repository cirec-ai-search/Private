import os
import sys

# ✅ FIX: Isolate and remove the script's own directory to stop shadowing the official library package
script_dir = os.path.dirname(os.path.abspath(__file__))
sys.path = [p for p in sys.path if p != script_dir and p != ""]

# ✅ Append the true backend project root path for proper app module routing
sys.path.append(r"C:\Projects\chem-platform\backend")

import asyncio
import asyncpg
from tqdm import tqdm
from app.core.config import settings
from app.search.elasticsearch import init_elasticsearch, index_article, es

# Direct database connection string matching your configurations
DB_URL = "postgresql://chemuser:Steph081006*@localhost:5434/chemdb"

async def main():
    print("🔌 Connecting to PostgreSQL database on port 5434...")
    try:
        pg_conn = await asyncpg.connect(DB_URL)
    except Exception as e:
        print(f"❌ PostgreSQL connection failed: {e}")
        return

    print("📡 Initialising Elasticsearch index structure...")
    try:
        await init_elasticsearch()
    except Exception as e:
        print(f"❌ Elasticsearch connection failed: {e}")
        print("💡 Ensure your local Elasticsearch Docker container/service is running!")
        await pg_conn.close()
        return

    print("🔍 Fetching articles from PostgreSQL...")
    records = await pg_conn.fetch("""
        SELECT 
            id, 
            title, 
            content, 
            created_at,
            COALESCE(slug, '') as slug
        FROM articles;
    """)

    if not records:
        print("⚠️ No articles found in your database table.")
        await pg_conn.close()
        return

    print(f"🚀 Found {len(records)} records. Syncing data into Elasticsearch index...")

    success_count = 0
    for row in tqdm(records, desc="Indexing Search Engine"):
        try:
            await index_article(
                article_id=row["id"],
                title=row["title"],
                summary=row["content"][:200] + "...", # Generate a quick snippet summary text
                content=row["content"],
                category="Chemicals",                  
                tags=[],
                is_published=True,
                created_at=row["created_at"]
            )
            success_count += 1
        except Exception as e:
            tqdm.write(f"❌ Failed to index article ID {row['id']}: {e}")

    print(f"\n✨ Sync complete! {success_count}/{len(records)} articles indexed in Elasticsearch.")
    
    await pg_conn.close()
    if es:
        await es.close()

if __name__ == "__main__":
    asyncio.run(main())
