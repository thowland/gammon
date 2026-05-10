#!/usr/bin/env bash
# Provision (or update) the gammon-pwa CloudFormation stack — ADR-0017.
#
# What this creates:
#   - Private S3 bucket for the static site
#   - CloudFront distribution with Origin Access Control (OAC)
#   - ACM cert for $DOMAIN_NAME (DNS-validated against $HOSTED_ZONE_ID)
#   - Route53 A-alias from $DOMAIN_NAME to the CloudFront distribution
#
# All resources live in us-east-1 (required for CloudFront-attached
# ACM certs; everything else co-locates there for stack simplicity).
#
# Configuration: copy `deploy.env.example` → `deploy.env` and fill in
# AWS_PROFILE + HOSTED_ZONE_ID. Both deploy scripts source it. Anything
# you set in the shell environment overrides the file.
#
# Required (in deploy.env or as env vars):
#   HOSTED_ZONE_ID  — Route53 zone id for the parent domain
#
# Optional:
#   STACK_NAME      — default: gammon-pwa
#   DOMAIN_NAME     — default: gammon.beta-site.us
#   AWS_PROFILE     — passed through to the AWS CLI
#   AWS_REGION      — pinned to us-east-1; do not change without
#                     reworking the stack (CloudFront cert constraint).
#
# Usage (with deploy.env populated):
#   npm run infra:deploy
# One-off override:
#   STACK_NAME=gammon-test npm run infra:deploy

set -euo pipefail

cd "$(dirname "$0")/.."

# Pull AWS_PROFILE / HOSTED_ZONE_ID / etc. from deploy.env if present.
# Existing env vars take precedence over file contents.
# shellcheck source=./load-deploy-env.sh
source "$(dirname "$0")/load-deploy-env.sh"

STACK_NAME="${STACK_NAME:-gammon-pwa}"
DOMAIN_NAME="${DOMAIN_NAME:-gammon.beta-site.us}"
REGION="us-east-1"

if [[ -z "${HOSTED_ZONE_ID:-}" ]]; then
  echo "ERROR: HOSTED_ZONE_ID is required." >&2
  echo "       Set it in deploy.env (copy from deploy.env.example) or export it." >&2
  echo "       Find your zone id via:" >&2
  echo "         aws route53 list-hosted-zones \\" >&2
  echo "           --query \"HostedZones[?Name=='beta-site.us.'].Id\" --output text" >&2
  echo "         (strip the leading /hostedzone/ prefix)" >&2
  exit 1
fi

echo "Deploying stack '$STACK_NAME' in $REGION for $DOMAIN_NAME..."
aws cloudformation deploy \
  --template-file infra/gammon-pwa.yaml \
  --stack-name "$STACK_NAME" \
  --region "$REGION" \
  --capabilities CAPABILITY_NAMED_IAM \
  --parameter-overrides \
    DomainName="$DOMAIN_NAME" \
    HostedZoneId="$HOSTED_ZONE_ID" \
    HostedZoneName="beta-site.us" \
  --no-fail-on-empty-changeset

echo
echo "Stack outputs:"
aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" \
  --region "$REGION" \
  --query 'Stacks[0].Outputs[*].[OutputKey,OutputValue]' \
  --output table

echo
echo "Next: run 'npm run deploy' to push the built site to S3."
