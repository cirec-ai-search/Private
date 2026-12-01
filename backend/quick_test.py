import asyncio
from app.api.routes.search import search_methanol

async def main():
    print("Running direct search test…")
    result = await search_methanol("Metafrax", 10)
    print("RESULT:")
    print(result)

asyncio.run(main())
