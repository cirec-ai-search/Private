# Deployment Guide — Local → GCP

## Architecture overview

```
LOCAL (Docker Compose)          GCP (Production)
─────────────────────           ─────────────────────────────
Postgres (container)     →      Cloud SQL (Postgres 16)
Elasticsearch (container) →     Compute Engine VM (e2-standard-2)
ChromaDB (container)     →      Compute Engine VM (e2-small)
FastAPI (container)      →      Cloud Run (chem-backend)
Next.js (container)      →      Cloud Run (chem-frontend)
Nginx (container)        →      Cloud Run handles routing
```

---

## PART A — Local Development

### Prerequisites
- Docker Desktop (docker.com/products/docker-desktop)
- Git

### 1. Extract and configure
```bash
tar -xzf chem-platform.tar.gz
cd chem-platform
cp .env.example .env
```

Edit `.env` — change exactly two values:
```
POSTGRES_PASSWORD=any_password_you_choose
SECRET_KEY=any_random_string_at_least_32_chars
```

Generate a strong SECRET_KEY with:
```bash
python3 -c "import secrets; print(secrets.token_hex(32))"
```

### 2. Start all services
```bash
docker compose up --build
```

First run takes 5–10 minutes (downloads Elasticsearch, embedding model).
Subsequent starts take ~30 seconds.

### 3. Create admin user
Open a second terminal:

```bash
# Register
curl -X POST http://localhost:8000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"yourpassword","full_name":"Admin"}'

# Promote to admin
docker exec -it chem_postgres psql -U chemuser -d chemdb \
  -c "UPDATE users SET is_admin=true WHERE email='admin@example.com';"
```

### 4. Open the app
| URL | What |
|---|---|
| http://localhost | Main app |
| http://localhost:8000/api/docs | API docs (Swagger) |
| http://localhost:9200 | Elasticsearch |
| http://localhost:8001 | ChromaDB |

### Daily commands
```bash
docker compose up          # start
docker compose down        # stop (data preserved)
docker compose down -v     # full reset (WIPES DATA)
docker compose logs -f backend    # view backend logs
docker compose logs -f frontend   # view frontend logs
```

---

## PART B — Deploy to GCP

### Prerequisites
1. **GCP account** with billing enabled — cloud.google.com
2. **GCP project** created — note your Project ID
3. **gcloud CLI** installed — cloud.google.com/sdk/docs/install
4. **Docker Desktop** running (same as local)

### One-time gcloud login
```bash
gcloud auth login
gcloud auth application-default login
```

---

### STEP 1 — Configure the scripts

Open every file in `deploy/scripts/` and replace:
```
your-gcp-project-id  →  your actual GCP project ID
```

Also update in `02_setup_infra.sh`:
```
DB_PASSWORD  →  a strong password (save this, you'll need it)
```

---

### STEP 2 — Run script 01: GCP project setup
```bash
chmod +x deploy/scripts/*.sh
bash deploy/scripts/01_setup_gcp.sh
```

This enables APIs and creates the Artifact Registry.
Takes ~2 minutes.

---

### STEP 3 — Run script 02: Create infrastructure
```bash
bash deploy/scripts/02_setup_infra.sh
```

This creates:
- Cloud SQL Postgres instance (~5 min)
- Elasticsearch VM with Docker (~3 min)
- ChromaDB VM with Docker (~2 min)
- Firewall rules (internal traffic only)

**IMPORTANT:** Copy the output at the end — you need those IP addresses.

```
DB_CONNECTION_NAME=your-project:us-central1:chem-postgres
ES_IP=10.128.x.x
CHROMA_IP=10.128.x.x
```

---

### STEP 4 — Run script 03: Store secrets
Fill in the values from Step 3 output into `03_store_secrets.sh`, then:

```bash
bash deploy/scripts/03_store_secrets.sh
```

This stores all sensitive values in GCP Secret Manager —
passwords never touch environment files on disk.

---

### STEP 5 — Run script 04: Build and deploy
```bash
bash deploy/scripts/04_build_and_deploy.sh
```

This:
1. Builds the backend Docker image and pushes to Artifact Registry
2. Builds the frontend Docker image and pushes to Artifact Registry
3. Deploys backend to Cloud Run
4. Deploys frontend to Cloud Run
5. Wires the CORS origins automatically

Takes ~8–12 minutes on first run.

At the end you'll see:
```
🌐 Frontend  : https://chem-frontend-xxxx-uc.a.run.app
⚙️  Backend   : https://chem-backend-xxxx-uc.a.run.app
📖 API docs  : https://chem-backend-xxxx-uc.a.run.app/api/docs
```

---

### STEP 6 — Create your GCP admin user
```bash
# Register via the live API
curl -X POST https://chem-backend-xxxx-uc.a.run.app/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"yourpassword","full_name":"Admin"}'

# Promote to admin
bash deploy/scripts/05_make_admin.sh
```

---

### Every future code update (after initial deploy)
```bash
# Redeploy everything
bash deploy/scripts/redeploy.sh

# Redeploy only backend
bash deploy/scripts/redeploy.sh backend

# Redeploy only frontend
bash deploy/scripts/redeploy.sh frontend
```

Update the `BACKEND_URL` and `FRONTEND_URL` in `redeploy.sh`
with the URLs from Step 5 first.

---

## Estimated GCP costs (monthly)

| Service | Spec | Approx cost |
|---|---|---|
| Cloud Run (backend) | 2GB, scales to zero | ~$5–15 |
| Cloud Run (frontend) | 512MB, scales to zero | ~$2–5 |
| Cloud SQL | db-f1-micro | ~$10 |
| Elasticsearch VM | e2-standard-2 | ~$50 |
| ChromaDB VM | e2-small | ~$13 |
| Artifact Registry | Storage | ~$1 |
| **Total** | | **~$81–94/month** |

> Tip: Stop the VMs when not in use to save cost during testing:
> ```bash
> gcloud compute instances stop chem-elasticsearch chem-chromadb --zone=us-central1-a
> gcloud compute instances start chem-elasticsearch chem-chromadb --zone=us-central1-a
> ```

---

## Troubleshooting

**Cloud Run: "container failed to start"**
```bash
gcloud run services logs read chem-backend --region=us-central1 --limit=50
```

**Cloud SQL connection issues**
- Make sure the service account has `roles/cloudsql.client`
- Check the DATABASE_URL secret has the correct connection name format

**Elasticsearch VM not responding**
```bash
gcloud compute ssh chem-elasticsearch --zone=us-central1-a
docker logs elasticsearch
docker ps
```

**ChromaDB VM not responding**
```bash
gcloud compute ssh chem-chromadb --zone=us-central1-a
docker logs chromadb
docker ps
```

**Frontend can't reach backend (CORS error)**
```bash
# Update CORS on backend
gcloud run services update chem-backend \
  --region=us-central1 \
  --update-env-vars="ALLOWED_ORIGINS=https://your-frontend-url.run.app,http://localhost:3000"
```
