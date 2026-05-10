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
# Required env vars (or override via flags):
#   HOSTED_ZONE_ID  — Route53 zone id for beta-site.us, e.g. Z1234567890ABC
#
# Optional env vars:
#   STACK_NAME      — default: gammon-pwa
#   DOMAIN_NAME     — default: gammon.beta-site.us
#   AWS_PROFILE     — passed through to the AWS CLI
#   AWS_REGION      — pinned to us-east-1; do not change without
#                     reworking the stack (CloudFront cert constraint).
#
# Usage:
#   HOSTED_ZONE_ID=Z123ABC ./scripts/infra-deploy.sh
#   AWS_PROFILE=personal HOSTED_ZONE_ID=Z123ABC npm run infra:deploy

set -euo pipefail

STACK_NAME="${STACK_NAME:-gammon-pwa}"
DOMAIN_NAME="${DOMAIN_NAME:-gammon.beta-site.us}"
REGION="us-east-1"

if [[ -z "${HOSTED_ZONE_ID:-}" ]]; then
  echo "ERROR: HOSTED_ZONE_ID is required (the Route53 zone id for the parent domain)." >&2
  echo "       Find it via: aws route53 list-hosted-zones-by-name --dns-name beta-site.us" >&2
  exit 1
fi

cd "$(dirname "$0")/.."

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
