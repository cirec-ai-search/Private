import chromadb

try:
    # Connect directly to your operational vector environment port
    client = chromadb.HttpClient(host="localhost", port=8002)
    
    # Try looking at both names to see which database has the records loaded
    target_collection = "russian_methanol_production"
    try:
        collection = client.get_collection(target_collection)
    except Exception:
        target_collection = "russian_methanol_producer"
        collection = client.get_collection(target_collection)
        
    results = collection.get(limit=3)
    ids = results.get("ids", [])
    metadatas = results.get("metadatas", [])
    
    print(f"\n📊 --- CHROMADB EXPERT FIELD ANALYSIS ({target_collection}) ---")
    print(f"Total documents indexed in workspace: {collection.count()}")
    
    if len(ids) == 0:
        print("⚠ The target collection is empty. Run upload_stream.py first.")
    else:
        for idx, (doc_id, meta) in enumerate(zip(ids, metadatas)):
            print(f"\nDocument Sample #{idx+1} (ID: {doc_id})")
            print("Available Metadata Keys & Values:")
            for key, val in meta.items():
                print(f"  🔹 [{key}]: {val} (Type: {type(val).__name__})")
except Exception as e:
    print(f"❌ Connection error: {e}")
