import os
import chromadb
from chromadb.config import Settings

def get_chroma_client():
    host = os.getenv("CHROMA_SERVER_HOST", os.getenv("CHROMA_HOST", "localhost"))
    port = int(os.getenv("CHROMA_SERVER_HTTP_PORT", os.getenv("CHROMA_PORT", 8002)))

    print("CHROMA CONNECT:", host, port)

    return chromadb.HttpClient(
        host=host,
        port=port,
        settings=Settings(
            anonymized_telemetry=False,
            allow_reset=True
        )
    )








