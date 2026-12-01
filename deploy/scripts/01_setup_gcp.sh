#!/bin/bash
# ============================================================
# STEP 1 — GCP Project Setup
# Run this ONCE before anything else.
# ============================================================
set -e

# ── EDIT THESE BEFORE RUNNING ────────────────────────────────
export PROJECT_ID="your-gcp-project-id"        # your GCP project ID
export REGION="us-central1"                     # GCP region
export ZONE="us-central1-a"                     # GCP zone
export APP_NAME="chem-platform"
# ─────────────────────────────────────────────────────────────

echo "▶ Setting GCP project..."
gcloud config set project $PROJECT_ID
gcloud config set compute/region $REGION
gcloud config set compute/zone $ZONE

echo "▶ Enabling required APIs..."
gcloud services enable \
  run.googleapis.com \
  sqladmin.googleapis.com \
  artifactregistry.googleapis.com \
  cloudbuild.googleapis.com \
  secretmanager.googleapis.com \
  compute.googleapis.com \
  vpcaccess.googleapis.com \
  servicenetworking.googleapis.com \
  --quiet

echo "▶ Creating Artifact Registry repository..."
gcloud artifacts repositories create $APP_NAME \
  --repository-format=docker \
  --location=$REGION \
  --description="Chemical Knowledge Platform images" \
  --quiet 2>/dev/null || echo "  (repository already exists)"

echo "▶ Configuring Docker auth for Artifact Registry..."
gcloud auth configure-docker ${REGION}-docker.pkg.dev --quiet

echo ""
echo "✅ GCP project setup complete!"
echo ""
echo "   Project ID : $PROJECT_ID"
echo "   Region     : $REGION"
echo "   Registry   : ${REGION}-docker.pkg.dev/${PROJECT_ID}/${APP_NAME}"
echo ""
echo "👉 Next: run  02_setup_infra.sh"
