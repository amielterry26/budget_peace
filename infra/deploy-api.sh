#!/bin/bash
# ========================================
# Deploy API to EC2
# ========================================
# Syncs code to EC2 and restarts PM2
# Uses 'deploy' user (non-root)

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
KEY_FILE="$HOME/.ssh/budget-peace-staging.pem"
DEPLOY_USER="deploy"

# Get EC2 IP
EC2_IP=$(aws ec2 describe-instances \
    --filters "Name=tag:Name,Values=budget-peace-staging-api" "Name=instance-state-name,Values=running" \
    --query "Reservations[0].Instances[0].PublicIpAddress" --output text)

if [ -z "$EC2_IP" ] || [ "$EC2_IP" == "None" ]; then
    echo "ERROR: EC2 instance not found or not running"
    exit 1
fi

echo "Deploying to ${DEPLOY_USER}@${EC2_IP}"

# Sync backend code
echo "Syncing code..."
rsync -avz --delete \
    --exclude 'node_modules' \
    --exclude '.env*' \
    --exclude 'tests' \
    --exclude 'coverage' \
    --exclude '.git' \
    --exclude 'dist' \
    -e "ssh -i ${KEY_FILE}" \
    "${SCRIPT_DIR}/../backend/" \
    "${DEPLOY_USER}@${EC2_IP}:/opt/budget-peace/"

# Install deps, build, restart
echo "Installing and restarting..."
ssh -i ${KEY_FILE} ${DEPLOY_USER}@${EC2_IP} << 'REMOTE'
source ~/.nvm/nvm.sh
cd /opt/budget-peace
npm ci --only=production
npx prisma generate
npx prisma migrate deploy
npm run build
pm2 restart api || pm2 start npm --name api -- start
pm2 save
REMOTE

echo ""
echo "Done!"
echo "API: http://${EC2_IP}:3000"
echo "Health: http://${EC2_IP}:3000/health"
