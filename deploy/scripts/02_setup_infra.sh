#!/bin/bash
# ============================================================
# STEP 2 — Create Infrastructure
# Cloud SQL (Postgres) + Elasticsearch VM + Chroma VM
# Run ONCE after 01_setup_gcp.sh
# ============================================================
set -e

# ── MUST MATCH 01_setup_gcp.sh ───────────────────────────────
export PROJECT_ID="your-gcp-project-id"
export REGION="us-central1"
export ZONE="us-central1-a"
export APP_NAME="chem-platform"

# ── DATABASE SETTINGS ────────────────────────────────────────
export DB_INSTANCE="chem-postgres"
export DB_NAME="chemdb"
export DB_USER="chemuser"
export DB_PASSWORD="ChangeMe_StrongPassword123!"   # CHANGE THIS

# ── VM SETTINGS ──────────────────────────────────────────────
export ES_VM_NAME="chem-elasticsearch"
export CHROMA_VM_NAME="chem-chromadb"
export VM_MACHINE_TYPE="e2-standard-2"             # 2 vCPU, 8GB RAM
# ─────────────────────────────────────────────────────────────

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo " Creating Cloud SQL (Postgres 16)"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

gcloud sql instances create $DB_INSTANCE \
  --database-version=POSTGRES_16 \
  --tier=db-f1-micro \
  --region=$REGION \
  --storage-auto-increase \
  --backup-start-time=03:00 \
  --quiet

gcloud sql databases create $DB_NAME \
  --instance=$DB_INSTANCE --quiet

gcloud sql users create $DB_USER \
  --instance=$DB_INSTANCE \
  --password=$DB_PASSWORD --quiet

export DB_CONNECTION_NAME=$(gcloud sql instances describe $DB_INSTANCE \
  --format="value(connectionName)")

echo "✅ Cloud SQL ready: $DB_CONNECTION_NAME"

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo " Creating Elasticsearch VM"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

gcloud compute instances create $ES_VM_NAME \
  --zone=$ZONE \
  --machine-type=$VM_MACHINE_TYPE \
  --image-family=debian-12 \
  --image-project=debian-cloud \
  --boot-disk-size=30GB \
  --tags=elasticsearch \
  --metadata=startup-script='#!/bin/bash
apt-get update -y
apt-get install -y docker.io
systemctl enable docker
systemctl start docker

# Elasticsearch needs this
sysctl -w vm.max_map_count=262144
echo "vm.max_map_count=262144" >> /etc/sysctl.conf

docker run -d \
  --name elasticsearch \
  --restart unless-stopped \
  -p 9200:9200 \
  -e "discovery.type=single-node" \
  -e "ES_JAVA_OPTS=-Xms512m -Xmx512m" \
  -e "xpack.security.enabled=false" \
  -e "xpack.security.http.ssl.enabled=false" \
  -v esdata:/usr/share/elasticsearch/data \
  docker.elastic.co/elasticsearch/elasticsearch:8.13.0
' --quiet

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo " Creating ChromaDB VM"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

gcloud compute instances create $CHROMA_VM_NAME \
  --zone=$ZONE \
  --machine-type=e2-small \
  --image-family=debian-12 \
  --image-project=debian-cloud \
  --boot-disk-size=20GB \
  --tags=chromadb \
  --metadata=startup-script='#!/bin/bash
apt-get update -y
apt-get install -y docker.io
systemctl enable docker
systemctl start docker

docker run -d \
  --name chromadb \
  --restart unless-stopped \
  -p 8000:8000 \
  -e ANONYMIZED_TELEMETRY=false \
  -v chromadata:/chroma/chroma \
  chromadb/chroma:0.5.0
' --quiet

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo " Firewall rules (internal only)"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

# Allow Cloud Run → Elasticsearch VM (internal VPC only)
gcloud compute firewall-rules create allow-elasticsearch-internal \
  --direction=INGRESS \
  --priority=1000 \
  --network=default \
  --action=ALLOW \
  --rules=tcp:9200 \
  --source-ranges=10.0.0.0/8 \
  --target-tags=elasticsearch \
  --quiet 2>/dev/null || echo "  (firewall rule already exists)"

# Allow Cloud Run → ChromaDB VM (internal VPC only)
gcloud compute firewall-rules create allow-chromadb-internal \
  --direction=INGRESS \
  --priority=1000 \
  --network=default \
  --action=ALLOW \
  --rules=tcp:8000 \
  --source-ranges=10.0.0.0/8 \
  --target-tags=chromadb \
  --quiet 2>/dev/null || echo "  (firewall rule already exists)"

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo " Getting VM internal IPs"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

export ES_IP=$(gcloud compute instances describe $ES_VM_NAME \
  --zone=$ZONE --format="value(networkInterfaces[0].networkIP)")

export CHROMA_IP=$(gcloud compute instances describe $CHROMA_VM_NAME \
  --zone=$ZONE --format="value(networkInterfaces[0].networkIP)")

echo ""
echo "✅ Infrastructure ready!"
echo ""
echo "   Cloud SQL connection : $DB_CONNECTION_NAME"
echo "   Elasticsearch IP     : $ES_IP (internal)"
echo "   ChromaDB IP          : $CHROMA_IP (internal)"
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo " SAVE THESE — needed in next steps:"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "  DB_CONNECTION_NAME=$DB_CONNECTION_NAME"
echo "  DB_PASSWORD=$DB_PASSWORD"
echo "  ES_IP=$ES_IP"
echo "  CHROMA_IP=$CHROMA_IP"
echo ""
echo "👉 Next: run  03_store_secrets.sh  (fill in values above first)"
