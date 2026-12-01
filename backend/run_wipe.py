import asyncio
from sqlalchemy import text
from app.db.session import async_session

async def clear():
    async with async_session() as s:
        await s.execute(text("TRUNCATE TABLE public.rubber_production_ledger RESTART IDENTITY CASCADE;"))
        await s.commit()
    print("✅ Success! Stale duplicate database entries wiped completely clean.")

if __name__ == "__main__":
    asyncio.run(clear())
