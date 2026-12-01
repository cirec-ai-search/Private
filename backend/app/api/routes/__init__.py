from .metadata import router as metadata_router
from .search import router as search_router

def init_routes(app):
    app.include_router(search_router, prefix="/api")
    app.include_router(metadata_router, prefix="/api")
