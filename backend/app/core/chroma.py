import chromadb
from pathlib import Path
 
CHROMA_DIR = Path(__file__).resolve().parents[3] / "chroma_db"
 
from app.core.chroma import get_chroma_client

client = get_chroma_client()

path=str(CHROMA_DIR)
)
 
def get_chroma_client():
return client