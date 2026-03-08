#!/bin/bash
# ========================================
# Budget Peace - Staging Deployment Script
# ========================================
# Run on EC2: bash deploy-staging.sh
# Or from local: scp + ssh

set -e

echo "🚀 Deploying Budget Peace API to staging..."

cd /opt/budget-peace-api

# Backup current .env
if [ -f .env ]; then
  cp .env .env.backup
fi

# Create staging .env with DB disabled
cat > .env << 'EOF'
# Budget Peace - Staging (DB disabled for UI work)
DB_ENABLED=false
DEV_AUTH=true
PORT=3000
NODE_ENV=staging
CORS_ORIGINS="https://d3ao9e90zjjhvm.cloudfront.net"
DEFAULT_TIMEZONE="America/Mexico_City"
EOF

echo "✅ Created .env with DB_ENABLED=false"

# Rebuild if needed
if [ -f package.json ]; then
  echo "📦 Installing dependencies..."
  npm ci --production=false

  echo "🔨 Building..."
  npm run build
fi

# Restart PM2
echo "🔄 Restarting PM2..."
pm2 restart budget-peace-api --update-env || pm2 start dist/src/index.js --name budget-peace-api

# Show status
echo ""
echo "✅ Deployment complete!"
echo ""
pm2 status
echo ""
echo "📋 Logs:"
pm2 logs budget-peace-api --lines 20 --nostream

echo ""
echo "🧪 Test endpoints:"
echo "   curl http://localhost:3000/health"
echo "   curl https://dfzq0x0fakl9y.cloudfront.net/health"
