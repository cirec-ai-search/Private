import os
import time
import logging
import requests
import threading
from concurrent.futures import ThreadPoolExecutor, as_completed
from tqdm import tqdm
import re
import unicodedata

# 🔄 Configured API Destinations (Backend Port 8001)
API_URL = "http://localhost:8001/api/articles/upload-txt"
ARTICLES_DIR = r"C:\Projects\chem-platform\backend\uploads\articles\cirec_net_export"
MAX_WORKERS = 4
MAX_RETRIES = 3
RETRY_DELAY = 2

# 📂 Explicit absolute paths to completely bypass the environment bugs
UPLOADED_INDEX = r"C:\Projects\chem-platform\backend\uploaded_index.txt"
SLUG_INDEX = r"C:\Projects\chem-platform\backend\slug_index.txt"

# Threading safety lock
index_lock = threading.Lock()

# 🚀 CRASH FIX: Log straight to the terminal screen to eliminate file open errors
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)

def load_index(path):
    if not os.path.exists(path):
        return set()
    with open(path, "r", encoding="utf-8") as f:
        return set(line.strip() for line in f)

def save_index(path, value):
    with index_lock:
        with open(path, "a", encoding="utf-8") as f:
            f.write(value + "\n")

def normalize_company_names(text: str) -> str:
    """Forces messy text casing modifications into standard uppercase fields."""
    if not text:
        return ""
    text = re.sub(re.compile(r'\bsibur\b', re.IGNORECASE), "SIBUR", text)
    text = re.sub(re.compile(r'\bmol\b', re.IGNORECASE), "MOL", text)
    return text

def slugify(text: str) -> str:
    """Generates a clean URL slug from the filename or text."""
    if not text:
        return ""
    text = unicodedata.normalize('NFKD', text).encode('ascii', 'ignore').decode('ascii')
    text = re.sub(r'[^\w\s-]', '', text).strip().lower()
    return re.sub(r'[-\s]+', '-', text)

def upload_file(file_path, uploaded_set, slug_set):
    """Handles individual file reading, preprocessing, and API upload with retries."""
    filename = os.path.basename(file_path)
    
    if filename in uploaded_set:
        return f"⏭️ Skipped (Already Uploaded): {filename}"

    clean_title = os.path.splitext(filename)[0]
    slug = slugify(clean_title)
    if slug in slug_set:
        return f"⏭️ Skipped (Duplicate Slug Match): {filename} -> {slug}"

    try:
        with open(file_path, "r", encoding="utf-8") as f:
            content = f.read()
        content = normalize_company_names(content)
    except Exception as e:
        return f"❌ Error reading {filename}: {e}"

    payload = {
        "title": clean_title,
        "slug": slug,
        "content": content
    }
    
    # Auth header removed to allow open local endpoint ingestion
    headers = {
        "Content-Type": "application/json"
    }

    for attempt in range(1, MAX_RETRIES + 1):
        try:
            response = requests.post(API_URL, json=payload, headers=headers, timeout=15)
            if 200 <= response.status_code <= 299:
                save_index(UPLOADED_INDEX, filename)
                save_index(SLUG_INDEX, slug)
                return f"✅ Successfully uploaded: {filename}"
            else:
                return f"❌ Attempt {attempt} failed for {filename}: Status {response.status_code} - {response.text}"
        except requests.RequestException as e:
            logging.warning(f"Attempt {attempt} failed for {filename}: Connection error {e}")
        
        if attempt < MAX_RETRIES:
            time.sleep(RETRY_DELAY)

    return f"❌ Completely failed to upload {filename} after {MAX_RETRIES} attempts."

def main():
    if not os.path.exists(ARTICLES_DIR):
        print(f"❌ Error: Articles directory not found at {ARTICLES_DIR}")
        return

    print("📂 Loading tracking indexes...")
    uploaded_set = load_index(UPLOADED_INDEX)
    slug_set = load_index(SLUG_INDEX)

    all_files = [
        os.path.join(ARTICLES_DIR, f) 
        for f in os.listdir(ARTICLES_DIR) 
        if f.endswith('.txt')
    ]
    
    if not all_files:
        print("⚠️ No .txt files found in target folder.")
        return

    print(f"🚀 Found {len(all_files)} files. Starting processing pool via {MAX_WORKERS} workers...")

    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
        futures = {
            executor.submit(upload_file, fp, uploaded_set, slug_set): fp 
            for fp in all_files
        }
        
        for future in tqdm(as_completed(futures), total=len(futures), desc="Uploading Articles"):
            result_message = future.result()
            if "❌" in result_message or "✅" in result_message:
                tqdm.write(result_message)

if __name__ == "__main__":
    main()



