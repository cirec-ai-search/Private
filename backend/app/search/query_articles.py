import os
import sys
import chromadb

COLLECTION_NAME = "russian_methanol_articles"

def ask_intel_database(user_question: str, max_results: int = 3):
    # Connect to the background ChromaDB engine
    chroma_client = chromadb.HttpClient(host="localhost", port=8002)
    
    try:
        collection = chroma_client.get_collection(name=COLLECTION_NAME)
    except Exception:
        print(f"❌ Error: Could not locate vector collection '{COLLECTION_NAME}'")
        return

    print(f"\n🧠 Analysing semantic vector space for: '{user_question}'...")
    
    # Execute high-dimensional vector search query
    results = collection.query(
        query_texts=[user_question],
        n_results=max_results,
        include=["documents", "metadatas", "distances"]
    )

    documents = results.get("documents", [[]])[0]
    metadatas = results.get("metadatas", [[]])[0]
    distances = results.get("distances", [[]])[0]

    if not documents:
        print("ℹ️ No directly relevant articles found matching that concept profile.")
        return

    print(f"🎉 Found {len(documents)} highly relevant intelligence disclosures:\n")
    print("=" * 90)

    for idx, (doc, meta, dist) in enumerate(zip(documents, metadatas, distances)):
        # Calculate a human-readable match confidence percentage from vector distance
        confidence = max(0, min(100, int((1.0 - dist) * 100)))
        source_file = meta.get("source_file", "Unknown Source File")
        category = meta.get("category", "General")

        print(f"📄 [MATCH {idx + 1}] — CONFIDENCE: {confidence}% | SOURCE: {source_file} | CAT: {category}")
        print("-" * 90)
        print(doc.strip())
        print("=" * 90)

if __name__ == "__main__":
    # Fallback default query if no arguments are passed via terminal
    default_query = "Azot Grodno Methanol production volume"
    
    if len(sys.argv) > 1:
        # Combine all command line trailing arguments into a single string
        search_query = " ".join(sys.argv[1:])
    else:
        search_query = default_query

    ask_intel_database(search_query)
