#!/bin/bash
# ========================================
# Update Web API URL for Deployment
# ========================================
# Updates the API_BASE in web/js/api.js to point to the deployed API

set -e

if [ -z "$1" ]; then
    echo "Usage: ./update-web-api-url.sh <API_URL>"
    echo "Example: ./update-web-api-url.sh http://budget-peace-staging-alb-123456.us-east-1.elb.amazonaws.com"
    exit 1
fi

API_URL="$1"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
API_JS="${SCRIPT_DIR}/../web/js/api.js"

echo "Updating API_BASE in ${API_JS}..."
echo "New API URL: ${API_URL}"

# Replace the API_BASE line
if [[ "$OSTYPE" == "darwin"* ]]; then
    # macOS
    sed -i '' "s|const API_BASE = '.*';|const API_BASE = '${API_URL}';|" "$API_JS"
else
    # Linux
    sed -i "s|const API_BASE = '.*';|const API_BASE = '${API_URL}';|" "$API_JS"
fi

echo "Done! API_BASE updated to: ${API_URL}"
echo ""
echo "Next: Sync web files to S3:"
echo "  aws s3 sync ../web s3://YOUR_BUCKET/"
