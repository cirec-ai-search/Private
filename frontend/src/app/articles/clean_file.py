import os

target_file = "page.tsx"

if os.path.exists(target_file):
    # Read the file text raw
    with open(target_file, "r", encoding="utf-8") as f:
        content = f.read()
    
    # Clean and normalize all mixed line terminators to standard Windows CRLF style
    cleaned_content = content.replace("\r\n", "\n").replace("\r", "\n").replace("\n", "\r\n")
    
    with open(target_file, "w", encoding="utf-8") as f:
        f.write(cleaned_content)
        
    print("✨ SUCCESS: All unusual line terminators have been scrubbed and standardized!")
else:
    print("❌ Could not locate page.tsx in this directory layer.")
