#!/usr/bin/env bash
# Build and deploy the PWA to the existing gammon-pwa stack — ADR-0017.
#
# Steps:
#   1. `npm run build` (produces dist/)
#   2. Read BucketName + DistributionId from the CloudFormation stack
#      outputs.
#   3. Sync dist/ to S3 with two cache profiles:
#       - hashed assets in dist/assets/  → 1y immutable
#       - everything else (index.html, sw.js, manifest, icons) → no-cache
#         so service-worker updates and `index.html` reroll roll out
#         on the next page load.
#   4. Issue a CloudFront invalidation for the no-cache surface
#      (`/index.html`, `/sw.js`, `/manifest.webmanifest`, `/registerSW.js`).
#
# Configuration: pulls AWS_PROFILE / STACK_NAME from `deploy.env` if
# present. Env vars override.
#
# Optional vars (in deploy.env or as env vars):
#   STACK_NAME    — default: gammon-pwa
#   AWS_PROFILE   — passed through to the AWS CLI
#   SKIP_BUILD    — if set to 1, skip `npm run build` (use existing dist/)
#
# Usage:
#   npm run deploy
#   SKIP_BUILD=1 npm run deploy        # reuse existing dist/

set -euo pipefail

cd "$(dirname "$0")/.."

# shellcheck source=./load-deploy-env.sh
source "$(dirname "$0")/load-deploy-env.sh"

STACK_NAME="${STACK_NAME:-gammon-pwa}"
REGION="us-east-1"

if [[ "${SKIP_BUILD:-0}" != "1" ]]; then
  echo "Building..."
  npm run build
fi

if [[ ! -d dist ]]; then
  echo "ERROR: dist/ not found. Run 'npm run build' first." >&2
  exit 1
fi

echo "Reading stack outputs..."
BUCKET=$(aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" --region "$REGION" \
  --query "Stacks[0].Outputs[?OutputKey=='BucketName'].OutputValue" \
  --output text)
DIST_ID=$(aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" --region "$REGION" \
  --query "Stacks[0].Outputs[?OutputKey=='DistributionId'].OutputValue" \
  --output text)

if [[ -z "$BUCKET" || -z "$DIST_ID" ]]; then
  echo "ERROR: Could not read BucketName / DistributionId from stack '$STACK_NAME'." >&2
  echo "       Has the stack been created? Try: npm run infra:deploy" >&2
  exit 1
fi

echo "Bucket:       $BUCKET"
echo "Distribution: $DIST_ID"
echo

# 1. Hashed assets — immutable, long-lived. Vite emits dist/assets/*-<hash>.{js,css}.
echo "Syncing hashed assets (1y immutable)..."
aws s3 sync dist/assets/ "s3://$BUCKET/assets/" \
  --delete \
  --cache-control "public, max-age=31536000, immutable"

# 2. Everything else — no-cache so updates ship promptly. The service
#    worker reads index.html on each navigation to detect new builds.
echo "Syncing root (no-cache)..."
aws s3 sync dist/ "s3://$BUCKET/" \
  --delete \
  --exclude "assets/*" \
  --cache-control "no-cache, no-store, must-revalidate"

# 3. Invalidate the no-cache surface so CloudFront edge caches don't
#    serve stale copies of the entry point or service worker.
echo "Creating CloudFront invalidation..."
aws cloudfront create-invalidation \
  --distribution-id "$DIST_ID" \
  --paths "/index.html" "/sw.js" "/manifest.webmanifest" "/registerSW.js" "/workbox-*.js" \
  --query 'Invalidation.{Id:Id,Status:Status}' \
  --output table

echo
echo "Deployed. Visit https://$(aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" --region "$REGION" \
  --query "Stacks[0].Outputs[?OutputKey=='SiteUrl'].OutputValue" \
  --output text | sed 's|^https://||')"
