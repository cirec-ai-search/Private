#!/bin/bash
# ============================================================
# STEP 4 — Build Docker images + Deploy to Cloud Run
# Run this every time you want to deploy (first time or update)
# ============================================================
set -e

# ── MUST MATCH PREVIOUS SCRIPTS ──────────────────────────────
export PROJECT_ID="your-gcp-project-id"
export REGION="us-central1"
export APP_NAME="chem-platform"
export REGISTRY="${REGION}-docker.pkg.dev/${PROJECT_ID}/${APP_NAME}"

# ── SERVICE ACCOUNT ──────────────────────────────────────────
export SA_NAME="chem-platform-sa"
export SA_EMAIL="${SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"

# ── FRONTEND PUBLIC URL ──────────────────────────────────────
# Leave empty on first deploy; fill in after first deploy outputs the URL
export FRONTEND_URL=""    # e.g. https://chem-frontend-xxxx-uc.a.run.app
export BACKEND_URL=""     # e.g. https://chem-backend-xxxx-uc.a.run.app
# ─────────────────────────────────────────────────────────────

# ─────────────────────────────────────────────────────────────
# SERVICE ACCOUNT SETUP (only needed first time)
# ─────────────────────────────────────────────────────────────
echo "▶ Setting up service account..."

gcloud iam service-accounts create $SA_NAME \
  --display-name="Chem Platform Service Account" \
  --quiet 2>/dev/null || echo "  (service account already exists)"

# Grant required roles
for role in \
  roles/cloudsql.client \
  roles/secretmanager.secretAccessor \
  roles/storage.objectViewer; do
  gcloud projects add-iam-policy-binding $PROJECT_ID \
    --member="serviceAccount:${SA_EMAIL}" \
    --role="$role" --quiet
done

echo "✅ Service account ready"

# ─────────────────────────────────────────────────────────────
# BUILD AND PUSH IMAGES
# ─────────────────────────────────────────────────────────────
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo " Building Backend image"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
cd "$(dirname "$0")/../../backend"

docker build \
  -f Dockerfile.prod \
  -t "${REGISTRY}/backend:latest" \
  .

docker push "${REGISTRY}/backend:latest"
echo "✅ Backend image pushed"

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo " Building Frontend image"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
cd "$(dirname "$0")/../../frontend"

# If backend URL is known, pass it as build arg
BUILD_ARG=""
if [ -n "$BACKEND_URL" ]; then
  BUILD_ARG="--build-arg NEXT_PUBLIC_API_URL=${BACKEND_URL}"
fi

docker build \
  -f Dockerfile.prod \
  $BUILD_ARG \
  -t "${REGISTRY}/frontend:latest" \
  .

docker push "${REGISTRY}/frontend:latest"
echo "✅ Frontend image pushed"

# ─────────────────────────────────────────────────────────────
# DEPLOY BACKEND TO CLOUD RUN
# ─────────────────────────────────────────────────────────────
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo " Deploying Backend to Cloud Run"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

DB_CONNECTION=$(gcloud secrets versions access latest --secret="chem-db-connection")
ES_URL=$(gcloud secrets versions access latest --secret="chem-es-url")
CHROMA_HOST=$(gcloud secrets versions access latest --secret="chem-chroma-host")
CHROMA_PORT=$(gcloud secrets versions access latest --secret="chem-chroma-port")

CORS_ORIGINS="http://localhost:3000"
if [ -n "$FRONTEND_URL" ]; then
  CORS_ORIGINS="${FRONTEND_URL},http://localhost:3000"
fi

gcloud run deploy chem-backend \
  --image="${REGISTRY}/backend:latest" \
  --region=$REGION \
  --platform=managed \
  --service-account=$SA_EMAIL \
  --add-cloudsql-instances=$DB_CONNECTION \
  --set-secrets="DATABASE_URL=chem-database-url:latest,SECRET_KEY=chem-secret-key" \
  --set-env-vars="ELASTICSEARCH_URL=${ES_URL},CHROMA_HOST=${CHROMA_HOST},CHROMA_PORT=${CHROMA_PORT},ALLOWED_ORIGINS=${CORS_ORIGINS}" \
  --memory=2Gi \
  --cpu=2 \
  --timeout=300 \
  --min-instances=0 \
  --max-instances=10 \
  --allow-unauthenticated \
  --quiet

export BACKEND_URL=$(gcloud run services describe chem-backend \
  --region=$REGION --format="value(status.url)")

echo "✅ Backend deployed: $BACKEND_URL"

# ─────────────────────────────────────────────────────────────
# DEPLOY FRONTEND TO CLOUD RUN
# ─────────────────────────────────────────────────────────────
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo " Deploying Frontend to Cloud Run"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

gcloud run deploy chem-frontend \
  --image="${REGISTRY}/frontend:latest" \
  --region=$REGION \
  --platform=managed \
  --service-account=$SA_EMAIL \
  --set-env-vars="NEXT_PUBLIC_API_URL=${BACKEND_URL}" \
  --memory=512Mi \
  --cpu=1 \
  --timeout=60 \
  --min-instances=0 \
  --max-instances=5 \
  --allow-unauthenticated \
  --quiet

export FRONTEND_URL=$(gcloud run services describe chem-frontend \
  --region=$REGION --format="value(status.url)")

echo "✅ Frontend deployed: $FRONTEND_URL"

# ─────────────────────────────────────────────────────────────
# UPDATE BACKEND CORS WITH REAL FRONTEND URL
# ─────────────────────────────────────────────────────────────
echo ""
echo "▶ Updating backend CORS with frontend URL..."

gcloud run services update chem-backend \
  --region=$REGION \
  --update-env-vars="ALLOWED_ORIGINS=${FRONTEND_URL},http://localhost:3000" \
  --quiet

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "✅ DEPLOYMENT COMPLETE"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "  🌐 Frontend  : $FRONTEND_URL"
echo "  ⚙️  Backend   : $BACKEND_URL"
echo "  📖 API docs  : ${BACKEND_URL}/api/docs"
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo " NEXT STEP: Create your admin user"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "  curl -X POST ${BACKEND_URL}/api/auth/register \\"
echo "    -H 'Content-Type: application/json' \\"
echo "    -d '{\"email\":\"admin@example.com\",\"password\":\"yourpassword\"}'"
echo ""
echo "  Then run 05_make_admin.sh to promote to admin."
