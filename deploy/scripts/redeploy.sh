#!/bin/bash
# ============================================================
# REDEPLOY — Use this every time you update your code
# Much faster than running 04 again — skips infra setup
# ============================================================
set -e

# ── FILL THESE IN (copy from 04_build_and_deploy.sh output) ─
export PROJECT_ID="your-gcp-project-id"
export REGION="us-central1"
export APP_NAME="chem-platform"
export REGISTRY="${REGION}-docker.pkg.dev/${PROJECT_ID}/${APP_NAME}"
export BACKEND_URL="https://chem-backend-xxxx-uc.a.run.app"    # from step 4
export FRONTEND_URL="https://chem-frontend-xxxx-uc.a.run.app"  # from step 4
# ─────────────────────────────────────────────────────────────

DEPLOY_BACKEND=true
DEPLOY_FRONTEND=true

# Optional: deploy only backend or frontend
# Usage: ./redeploy.sh backend
#        ./redeploy.sh frontend
if [ "$1" = "backend" ]; then DEPLOY_FRONTEND=false; fi
if [ "$1" = "frontend" ]; then DEPLOY_BACKEND=false; fi

if $DEPLOY_BACKEND; then
  echo "▶ Building & pushing backend..."
  cd "$(dirname "$0")/../../backend"
  docker build -f Dockerfile.prod -t "${REGISTRY}/backend:latest" .
  docker push "${REGISTRY}/backend:latest"
  gcloud run deploy chem-backend \
    --image="${REGISTRY}/backend:latest" \
    --region=$REGION --quiet
  echo "✅ Backend redeployed"
fi

if $DEPLOY_FRONTEND; then
  echo "▶ Building & pushing frontend..."
  cd "$(dirname "$0")/../../frontend"
  docker build -f Dockerfile.prod \
    --build-arg NEXT_PUBLIC_API_URL=$BACKEND_URL \
    -t "${REGISTRY}/frontend:latest" .
  docker push "${REGISTRY}/frontend:latest"
  gcloud run deploy chem-frontend \
    --image="${REGISTRY}/frontend:latest" \
    --region=$REGION --quiet
  echo "✅ Frontend redeployed"
fi

echo ""
echo "🚀 Redeploy complete!"
echo "   Frontend : $FRONTEND_URL"
echo "   Backend  : $BACKEND_URL"
