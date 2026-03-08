#!/bin/bash
# ========================================
# Sync Web to S3 + Invalidate CloudFront
# ========================================

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
S3_BUCKET="budget-peace-web-staging-${AWS_ACCOUNT_ID}"

echo "Syncing web files to S3..."
aws s3 sync "${SCRIPT_DIR}/../web" "s3://${S3_BUCKET}/" \
    --exclude "node_modules/*" \
    --exclude "package*.json" \
    --delete

# Invalidate CloudFront cache
CF_DIST_ID=$(aws cloudfront list-distributions \
    --query "DistributionList.Items[?Comment=='budget-peace-staging'].Id | [0]" \
    --output text)

if [ -n "$CF_DIST_ID" ] && [ "$CF_DIST_ID" != "None" ] && [ "$CF_DIST_ID" != "null" ]; then
    echo "Invalidating CloudFront cache..."
    aws cloudfront create-invalidation --distribution-id $CF_DIST_ID --paths "/*" > /dev/null
fi

# Get CloudFront domain
CF_DOMAIN=$(aws cloudfront get-distribution --id $CF_DIST_ID --query "Distribution.DomainName" --output text 2>/dev/null || echo "")

echo ""
echo "Done! Web: https://${CF_DOMAIN}"
