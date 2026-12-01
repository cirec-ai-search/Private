#!/bin/bash
# ============================================================
# STEP 3 — Store Secrets in GCP Secret Manager
# Fill in the values from 02_setup_infra.sh output first!
# ============================================================
set -e

# ── MUST MATCH PREVIOUS SCRIPTS ──────────────────────────────
export PROJECT_ID="your-gcp-project-id"
export REGION="us-central1"
export APP_NAME="chem-platform"

# ── FILL IN FROM 02_setup_infra.sh OUTPUT ────────────────────
export DB_CONNECTION_NAME="your-project:us-central1:chem-postgres"
export DB_USER="chemuser"
export DB_NAME="chemdb"
export DB_PASSWORD="ChangeMe_StrongPassword123!"
export ES_IP="10.x.x.x"          # internal IP from step 2 output
export CHROMA_IP="10.x.x.x"      # internal IP from step 2 output

# ── GENERATE A STRONG SECRET KEY ─────────────────────────────
# Run this in your terminal to generate one:
#   python3 -c "import secrets; print(secrets.token_hex(32))"
export SECRET_KEY="paste-your-generated-secret-key-here"
# ─────────────────────────────────────────────────────────────

create_secret() {
  local name=$1
  local value=$2
  echo -n "$value" | gcloud secrets create "$name" \
    --data-file=- \
    --replication-policy=automatic \
    --quiet 2>/dev/null || \
  echo -n "$value" | gcloud secrets versions add "$name" \
    --data-file=- --quiet
  echo "  ✓ $name"
}

echo "▶ Storing secrets in Secret Manager..."

# Database URL — uses Cloud SQL connector format for Cloud Run
create_secret "chem-database-url" \
  "postgresql+asyncpg://${DB_USER}:${DB_PASSWORD}@/${DB_NAME}?host=/cloudsql/${DB_CONNECTION_NAME}"

create_secret "chem-secret-key"     "$SECRET_KEY"
create_secret "chem-db-password"    "$DB_PASSWORD"
create_secret "chem-es-url"         "http://${ES_IP}:9200"
create_secret "chem-chroma-host"    "$CHROMA_IP"
create_secret "chem-chroma-port"    "8000"
create_secret "chem-db-connection"  "$DB_CONNECTION_NAME"

echo ""
echo "✅ All secrets stored in Secret Manager!"
echo ""
echo "👉 Next: run  04_build_and_deploy.sh"
