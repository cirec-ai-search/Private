import asyncio
import bcrypt
import asyncpg

# Database connection details matching your precise .env configurations
DB_URL = "postgresql://chemuser:Steph081006*@localhost:5434/chemdb"

def generate_bcrypt_hash(password: str) -> str:
    """Generates a proper FastAPI-compatible bcrypt hash string."""
    # Generate salt and hash the password
    salt = bcrypt.gensalt()
    hashed = bcrypt.hashpw(password.encode('utf-8'), salt)
    # Convert bytes to string format for PostgreSQL varchar column field insertion
    return hashed.decode('utf-8')

async def main():
    email = "als@cirec.net"
    raw_password = "Steph081006*"
    hashed_password = generate_bcrypt_hash(raw_password)
    
    print("🔌 Connecting to the database on port 5434...")
    try:
        conn = await asyncpg.connect(DB_URL)
    except Exception as e:
        print(f"❌ Connection failed: {e}")
        return

    try:
        # Check if user profile already exists
        user = await conn.fetchrow("SELECT id FROM users WHERE email = $1", email)
        
        if user:
            print(f"Found active user profile for {email}. Synchronizing authentication hash...")
            await conn.execute(
                "UPDATE users SET hashed_password = $1 WHERE email = $2", 
                hashed_password, email
            )
            print(f"✅ Password hash updated successfully to standard bcrypt format.")
        else:
            print(f"⚠️ Profile '{email}' not found in the users table. Seeding new admin account...")
            await conn.execute(
                "INSERT INTO users (email, hashed_password, is_active, is_admin) VALUES ($1, $2, True, True)",
                email, hashed_password
            )
            print(f"✅ Admin profile created and populated successfully.")
            
    except Exception as e:
        print(f"❌ Error updating database state: {e}")
    finally:
        await conn.close()

if __name__ == "__main__":
    asyncio.run(main())

