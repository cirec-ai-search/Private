from chromadb import HttpClient

# Connect to your running Chroma server
client = HttpClient(host="localhost", port=8000)

collection = client.get_collection("russian_methanol_producer")

print("\n=== COLLECTION INFO ===")
print("Name:", collection.name)

# Count total items
results = collection.get()
print("Total items:", len(results["ids"]))

# Show first 10 items
print("\n=== SAMPLE ITEMS (first 10) ===")
for i in range(min(10, len(results["ids"]))):
    print(f"{i+1}. {results['ids'][i]}  |  {results['metadatas'][i]}")
