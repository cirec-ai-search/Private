import asyncio
import asyncpg

DB_URL = "postgresql://chemuser:Steph081006*@localhost:5434/chemdb"

async def main():
    print("🔌 Connecting to PostgreSQL database on port 5434...")
    try:
        conn = await asyncpg.connect(DB_URL)
    except Exception as e:
        print(f"❌ Connection failed: {e}")
        return

    print("📊 Counting records before deduplication...")
    before_count = await conn.fetchval("SELECT COUNT(*) FROM articles;")
    print(f"🔹 Total rows currently in database: {before_count}")

    print("🚀 Running lightning-fast hash-based deduplication query...")
    try:
        # ✅ FIX: Uses an optimized Window function over MD5 hashes.
        # This finishes in seconds instead of freezing your CPU.
        result = await conn.execute("""
            WITH duplicate_tracker AS (
                SELECT id, 
                       ROW_NUMBER() OVER (PARTITION BY md5(content) ORDER BY id) as row_num
                FROM articles
            )
            DELETE FROM articles
            WHERE id IN (
                SELECT id 
                FROM duplicate_tracker 
                WHERE row_num > 1
            );
        """)
        
        after_count = await conn.fetchval("SELECT COUNT(*) FROM articles;")
        print(f"✨ Fast deduplication complete!")
        print(f"✅ Clean database rows remaining: {after_count} (Expected: ~20,393)")
        
    except Exception as e:
        print(f"❌ Error during deduplication: {e}")
    finally:
        await conn.close()

if __name__ == "__main__":
    asyncio.run(main())

