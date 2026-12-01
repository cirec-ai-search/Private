#!/bin/bash
# ============================================================
# STEP 5 — Promote a user to admin in Cloud SQL
# ============================================================
set -e

# ── FILL THESE IN ────────────────────────────────────────────
export PROJECT_ID="your-gcp-project-id"
export DB_INSTANCE="chem-postgres"
export DB_NAME="chemdb"
export DB_USER="chemuser"
export ADMIN_EMAIL="admin@example.com"    # email you registered with
# ─────────────────────────────────────────────────────────────

echo "▶ Promoting $ADMIN_EMAIL to admin in Cloud SQL..."

gcloud sql connect $DB_INSTANCE \
  --user=$DB_USER \
  --database=$DB_NAME \
  --quiet << SQL
UPDATE users SET is_admin=true WHERE email='${ADMIN_EMAIL}';
SELECT id, email, is_admin FROM users WHERE email='${ADMIN_EMAIL}';
SQL

echo ""
echo "✅ Done! $ADMIN_EMAIL is now an admin."
echo "   Log in at your frontend URL and go to /admin"
