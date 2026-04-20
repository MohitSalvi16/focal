#!/usr/bin/env bash
# Deploy Focus Guardian AI to Google Cloud Run.
# One-shot, idempotent. Safe to re-run.

set -euo pipefail

PROJECT_ID="${PROJECT_ID:-}"
REGION="${REGION:-asia-south1}"
API_SERVICE="${API_SERVICE:-focus-guardian-api}"
WEB_SERVICE="${WEB_SERVICE:-focus-guardian-web}"
GEMINI_API_KEY="${GEMINI_API_KEY:-}"

if [[ -z "${PROJECT_ID}" ]]; then
  echo "ERROR: Set PROJECT_ID env var. Example:"
  echo "  export PROJECT_ID=my-gcp-project-id"
  exit 1
fi

gcloud config set project "${PROJECT_ID}" >/dev/null

echo "==> Enabling required APIs (idempotent)"
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com >/dev/null

# ---------- Backend ----------
echo "==> Deploying backend to Cloud Run (${API_SERVICE})"
BACKEND_ENVS="NODE_ENV=production,ALLOWED_ORIGINS=*,APP_VERSION=1.0.0"
if [[ -n "${GEMINI_API_KEY}" ]]; then
  BACKEND_ENVS="${BACKEND_ENVS},GEMINI_API_KEY=${GEMINI_API_KEY}"
fi

gcloud run deploy "${API_SERVICE}" \
  --source=backend \
  --region="${REGION}" \
  --allow-unauthenticated \
  --set-env-vars="${BACKEND_ENVS}" \
  --memory=512Mi \
  --cpu=1 \
  --min-instances=0 \
  --max-instances=5 \
  --quiet

API_URL="$(gcloud run services describe "${API_SERVICE}" --region="${REGION}" --format='value(status.url)')"
echo "==> Backend live at: ${API_URL}"

# ---------- Frontend ----------
echo "==> Writing frontend/.env.production with VITE_API_BASE=${API_URL}"
cat > frontend/.env.production <<EOF
VITE_API_BASE=${API_URL}
EOF

echo "==> Deploying frontend to Cloud Run (${WEB_SERVICE})"
gcloud run deploy "${WEB_SERVICE}" \
  --source=frontend \
  --region="${REGION}" \
  --allow-unauthenticated \
  --memory=256Mi \
  --cpu=1 \
  --min-instances=0 \
  --max-instances=5 \
  --quiet

WEB_URL="$(gcloud run services describe "${WEB_SERVICE}" --region="${REGION}" --format='value(status.url)')"
echo "==> Frontend live at: ${WEB_URL}"

# ---------- Lock down CORS to the deployed frontend ----------
echo "==> Locking backend CORS to ${WEB_URL}"
BACKEND_ENVS_LOCKED="NODE_ENV=production,ALLOWED_ORIGINS=${WEB_URL},APP_VERSION=1.0.0"
if [[ -n "${GEMINI_API_KEY}" ]]; then
  BACKEND_ENVS_LOCKED="${BACKEND_ENVS_LOCKED},GEMINI_API_KEY=${GEMINI_API_KEY}"
fi

gcloud run services update "${API_SERVICE}" \
  --region="${REGION}" \
  --set-env-vars="${BACKEND_ENVS_LOCKED}" \
  --quiet

echo ""
echo "================================================"
echo "Deploy complete."
echo "API:  ${API_URL}"
echo "WEB:  ${WEB_URL}  <-- submit this as the Cloud Run URL"
echo "================================================"
