import asyncio
import asyncpg

DB_URL = "postgresql://chemuser:Steph081006*@localhost:5434/chemdb"

async def main():
    print("🔌 Inspection probe connecting...")
    conn = await asyncpg.connect(DB_URL)
    try:
        # Fetching column definitions for the users table
        columns = await conn.fetch("""
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = 'users';
        """)
        
        if not columns:
            print("❌ The table 'users' does not exist in this database. Existing tables are:")
            tables = await conn.fetch("SELECT table_name FROM information_schema.tables WHERE table_schema='public';")
            for t in tables:
                print(f" - {t['table_name']}")
            return

        print("\n📋 Columns discovered inside your 'users' table:")
        for col in columns:
            print(f" 🔹 {col['column_name']} ({col['data_type']})")
            
    except Exception as e:
        print(f"❌ Error during probe: {e}")
    finally:
        await conn.close()

if __name__ == "__main__":
    asyncio.run(main())
