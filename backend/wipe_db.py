# 1. Compile the self-contained python cleanup utility file
cat << 'EOF' > patch_db.py
import asyncio
import urllib.parse
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy import text

_raw_pass = "Steph081006*"  
_safe_pass = urllib.parse.quote_plus(_raw_pass)

# Connects to your container instance context
DATABASE_URL = f"postgresql+asyncpg://chemuser:{_safe_pass}@127.0.0.1:5434/chemdb"

async def patch():
    print("🔌 Opening direct engine link to Docker container pool...")
    engine = create_async_engine(DATABASE_URL)
    async with engine.begin() as conn:
        print("💥 Force-terminating background locking connection streams...")
        # Kills active background lock processes holding structural queries open
        await conn.execute(text("""
            SELECT pg_terminate_backend(pid) 
            FROM pg_stat_activity 
            WHERE datname = 'chemdb' AND pid <> pg_backend_pid();
        """))
        
        print("扫 Wiping table cached record entries completely clean...")
        await conn.execute(text("TRUNCATE TABLE public.rubber_production_ledger RESTART IDENTITY CASCADE;"))
        print("✅ Database table storage volume is now 100% empty and ready!")

if __name__ == "__main__":
    asyncio.run(patch())
EOF

# 2. Run the patch file using your active virtual environment Python compiler
python patch_db.py

forceWipeTable();

