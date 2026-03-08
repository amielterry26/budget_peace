#!/bin/bash
# ========================================
# Budget Peace - EC2 Staging Deployment
# ========================================
# Arcane Standard EC2 Deployment
#
# Stack: EC2 + RDS + S3/CloudFront
# No containers, no orchestration, no ALB
# ========================================

set -e

AWS_REGION="us-east-1"
APP_NAME="budget-peace"
KEY_NAME="budget-peace-staging"

# Locked versions
NODE_VERSION="20.11.0"

# Resource names
EC2_NAME="${APP_NAME}-staging-api"
RDS_NAME="${APP_NAME}-staging-db"
S3_BUCKET="${APP_NAME}-web-staging-$(aws sts get-caller-identity --query Account --output text)"

echo "============================================"
echo "Budget Peace - EC2 Staging Deployment"
echo "============================================"
echo "Node Version: ${NODE_VERSION}"
echo ""

# ----------------------------------------
# Prerequisites
# ----------------------------------------

echo "[1/7] Checking prerequisites..."

command -v aws >/dev/null || { echo "ERROR: AWS CLI not found"; exit 1; }
command -v jq >/dev/null || { echo "ERROR: jq not found (brew install jq)"; exit 1; }

AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
echo "AWS Account: ${AWS_ACCOUNT_ID}"

# ----------------------------------------
# SSH Key Pair
# ----------------------------------------

echo ""
echo "[2/7] Setting up SSH key pair..."

KEY_EXISTS=$(aws ec2 describe-key-pairs --key-names $KEY_NAME 2>/dev/null || echo "")
if [ -z "$KEY_EXISTS" ]; then
    echo "Creating SSH key pair..."
    aws ec2 create-key-pair --key-name $KEY_NAME --query 'KeyMaterial' --output text > ~/.ssh/${KEY_NAME}.pem
    chmod 400 ~/.ssh/${KEY_NAME}.pem
    echo "Key saved: ~/.ssh/${KEY_NAME}.pem"
else
    echo "Key pair exists: ${KEY_NAME}"
fi

# ----------------------------------------
# Security Groups (default VPC, hardened)
# ----------------------------------------

echo ""
echo "[3/7] Creating security groups..."

DEFAULT_VPC=$(aws ec2 describe-vpcs --filters "Name=isDefault,Values=true" --query "Vpcs[0].VpcId" --output text)
echo "Using default VPC: ${DEFAULT_VPC}"

# API Security Group - SSH, HTTP, HTTPS, app port
API_SG_NAME="${APP_NAME}-staging-api-sg"
API_SG_ID=$(aws ec2 describe-security-groups --filters "Name=group-name,Values=${API_SG_NAME}" --query "SecurityGroups[0].GroupId" --output text 2>/dev/null || echo "None")

if [ "$API_SG_ID" == "None" ] || [ -z "$API_SG_ID" ]; then
    echo "Creating API security group..."
    API_SG_ID=$(aws ec2 create-security-group \
        --group-name "${API_SG_NAME}" \
        --description "Budget Peace API - SSH, HTTP, HTTPS, 3000" \
        --vpc-id $DEFAULT_VPC \
        --query "GroupId" --output text)

    aws ec2 authorize-security-group-ingress --group-id $API_SG_ID --protocol tcp --port 22 --cidr 0.0.0.0/0
    aws ec2 authorize-security-group-ingress --group-id $API_SG_ID --protocol tcp --port 80 --cidr 0.0.0.0/0
    aws ec2 authorize-security-group-ingress --group-id $API_SG_ID --protocol tcp --port 443 --cidr 0.0.0.0/0
    aws ec2 authorize-security-group-ingress --group-id $API_SG_ID --protocol tcp --port 3000 --cidr 0.0.0.0/0
    echo "Created: ${API_SG_ID}"
else
    echo "API SG exists: ${API_SG_ID}"
fi

# RDS Security Group - ONLY from API SG, no public access
RDS_SG_NAME="${APP_NAME}-staging-rds-sg"
RDS_SG_ID=$(aws ec2 describe-security-groups --filters "Name=group-name,Values=${RDS_SG_NAME}" --query "SecurityGroups[0].GroupId" --output text 2>/dev/null || echo "None")

if [ "$RDS_SG_ID" == "None" ] || [ -z "$RDS_SG_ID" ]; then
    echo "Creating RDS security group (EC2-only access)..."
    RDS_SG_ID=$(aws ec2 create-security-group \
        --group-name "${RDS_SG_NAME}" \
        --description "Budget Peace RDS - Postgres from API SG only" \
        --vpc-id $DEFAULT_VPC \
        --query "GroupId" --output text)

    # ONLY allow from API security group - no public access
    aws ec2 authorize-security-group-ingress \
        --group-id $RDS_SG_ID \
        --protocol tcp \
        --port 5432 \
        --source-group $API_SG_ID
    echo "Created: ${RDS_SG_ID} (locked to API SG)"
else
    echo "RDS SG exists: ${RDS_SG_ID}"
fi

# ----------------------------------------
# RDS Postgres (private, with snapshots)
# ----------------------------------------

echo ""
echo "[4/7] Creating RDS Postgres..."

DB_PASSWORD=$(openssl rand -base64 16 | tr -dc 'a-zA-Z0-9' | head -c 20)

RDS_EXISTS=$(aws rds describe-db-instances --db-instance-identifier $RDS_NAME 2>/dev/null | jq -r '.DBInstances[0].DBInstanceStatus' || echo "")

if [ -z "$RDS_EXISTS" ] || [ "$RDS_EXISTS" == "null" ]; then
    echo "Creating RDS instance (5-10 min)..."
    aws rds create-db-instance \
        --db-instance-identifier $RDS_NAME \
        --db-instance-class db.t3.micro \
        --engine postgres \
        --engine-version "15" \
        --master-username budget_peace \
        --master-user-password "$DB_PASSWORD" \
        --allocated-storage 20 \
        --db-name budget_peace \
        --vpc-security-group-ids $RDS_SG_ID \
        --no-publicly-accessible \
        --backup-retention-period 7 \
        --preferred-backup-window "04:00-05:00" \
        --storage-type gp2 \
        --no-multi-az \
        --copy-tags-to-snapshot \
        --tags Key=Name,Value=${RDS_NAME}

    echo "Waiting for RDS..."
    aws rds wait db-instance-available --db-instance-identifier $RDS_NAME
    echo "RDS created with 7-day automated backups"
else
    echo "RDS exists (status: ${RDS_EXISTS})"
    echo "NOTE: Using existing DB password from .env"
    DB_PASSWORD="<existing>"
fi

RDS_ENDPOINT=$(aws rds describe-db-instances --db-instance-identifier $RDS_NAME --query "DBInstances[0].Endpoint.Address" --output text)
echo "RDS Endpoint: ${RDS_ENDPOINT}"
echo "RDS Access: Private (EC2 SG only)"

# ----------------------------------------
# EC2 Instance (dedicated deploy user)
# ----------------------------------------

echo ""
echo "[5/7] Creating EC2 instance..."

AMI_ID=$(aws ec2 describe-images \
    --owners amazon \
    --filters "Name=name,Values=al2023-ami-2023*-x86_64" "Name=state,Values=available" \
    --query "Images | sort_by(@, &CreationDate) | [-1].ImageId" \
    --output text)
echo "Using AMI: ${AMI_ID}"

EC2_EXISTS=$(aws ec2 describe-instances \
    --filters "Name=tag:Name,Values=${EC2_NAME}" "Name=instance-state-name,Values=running,pending,stopped" \
    --query "Reservations[0].Instances[0].InstanceId" --output text 2>/dev/null || echo "None")

if [ "$EC2_EXISTS" == "None" ] || [ -z "$EC2_EXISTS" ]; then
    echo "Launching EC2..."

    # User data: setup deploy user, nvm, locked Node version, PM2 with startup
    USER_DATA=$(cat << EOF
#!/bin/bash
set -e
exec > /var/log/user-data.log 2>&1

echo "=== EC2 Bootstrap Start ==="

# Create deploy user with sudo access
useradd -m -s /bin/bash deploy
echo "deploy ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers.d/deploy
chmod 440 /etc/sudoers.d/deploy

# Copy SSH authorized_keys from ec2-user to deploy
mkdir -p /home/deploy/.ssh
cp /home/ec2-user/.ssh/authorized_keys /home/deploy/.ssh/
chown -R deploy:deploy /home/deploy/.ssh
chmod 700 /home/deploy/.ssh
chmod 600 /home/deploy/.ssh/authorized_keys

# Install nvm and Node for deploy user
sudo -u deploy bash << 'DEPLOY_SETUP'
# Install nvm
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
export NVM_DIR="/home/deploy/.nvm"
[ -s "\$NVM_DIR/nvm.sh" ] && . "\$NVM_DIR/nvm.sh"

# Install locked Node version
nvm install ${NODE_VERSION}
nvm use ${NODE_VERSION}
nvm alias default ${NODE_VERSION}

# Install PM2 globally
npm install -g pm2

# Setup PM2 startup (creates systemd service)
pm2 startup systemd -u deploy --hp /home/deploy | tail -1 | sudo bash
DEPLOY_SETUP

# Create app directory
mkdir -p /opt/budget-peace
chown deploy:deploy /opt/budget-peace

echo "=== EC2 Bootstrap Complete ==="
echo "Node version: ${NODE_VERSION}"
echo "User: deploy"
EOF
)

    INSTANCE_ID=$(aws ec2 run-instances \
        --image-id $AMI_ID \
        --instance-type t3.micro \
        --key-name $KEY_NAME \
        --security-group-ids $API_SG_ID \
        --user-data "$USER_DATA" \
        --tag-specifications "ResourceType=instance,Tags=[{Key=Name,Value=${EC2_NAME}}]" \
        --query "Instances[0].InstanceId" --output text)

    echo "Instance: ${INSTANCE_ID}"
    echo "Waiting for instance..."
    aws ec2 wait instance-running --instance-ids $INSTANCE_ID

    echo ""
    echo "NOTE: Wait ~2 minutes for user-data bootstrap to complete"
    echo "Check progress: ssh -i ~/.ssh/${KEY_NAME}.pem ec2-user@<IP> 'tail -f /var/log/user-data.log'"
else
    INSTANCE_ID=$EC2_EXISTS
    echo "EC2 exists: ${INSTANCE_ID}"
fi

EC2_IP=$(aws ec2 describe-instances --instance-ids $INSTANCE_ID --query "Reservations[0].Instances[0].PublicIpAddress" --output text)
echo "EC2 IP: ${EC2_IP}"

# ----------------------------------------
# S3 + CloudFront
# ----------------------------------------

echo ""
echo "[6/7] Creating S3 + CloudFront..."

aws s3api head-bucket --bucket $S3_BUCKET 2>/dev/null || {
    echo "Creating S3 bucket..."
    aws s3api create-bucket --bucket $S3_BUCKET --region $AWS_REGION
    aws s3 website s3://${S3_BUCKET}/ --index-document index.html --error-document index.html
}

aws s3api put-public-access-block --bucket $S3_BUCKET \
    --public-access-block-configuration "BlockPublicAcls=false,IgnorePublicAcls=false,BlockPublicPolicy=false,RestrictPublicBuckets=false" 2>/dev/null || true

aws s3api put-bucket-policy --bucket $S3_BUCKET --policy "{
    \"Version\": \"2012-10-17\",
    \"Statement\": [{
        \"Sid\": \"PublicRead\",
        \"Effect\": \"Allow\",
        \"Principal\": \"*\",
        \"Action\": \"s3:GetObject\",
        \"Resource\": \"arn:aws:s3:::${S3_BUCKET}/*\"
    }]
}"

CF_DIST_ID=$(aws cloudfront list-distributions \
    --query "DistributionList.Items[?Comment=='${APP_NAME}-staging'].Id | [0]" \
    --output text 2>/dev/null || echo "None")

if [ "$CF_DIST_ID" == "None" ] || [ -z "$CF_DIST_ID" ] || [ "$CF_DIST_ID" == "null" ]; then
    echo "Creating CloudFront..."
    CF_RESULT=$(aws cloudfront create-distribution \
        --distribution-config "{
            \"CallerReference\": \"${S3_BUCKET}-$(date +%s)\",
            \"Comment\": \"${APP_NAME}-staging\",
            \"DefaultCacheBehavior\": {
                \"TargetOriginId\": \"S3-${S3_BUCKET}\",
                \"ViewerProtocolPolicy\": \"redirect-to-https\",
                \"AllowedMethods\": [\"GET\", \"HEAD\"],
                \"CachedMethods\": [\"GET\", \"HEAD\"],
                \"ForwardedValues\": {\"QueryString\": false, \"Cookies\": {\"Forward\": \"none\"}},
                \"MinTTL\": 0, \"DefaultTTL\": 86400, \"MaxTTL\": 31536000,
                \"Compress\": true
            },
            \"Origins\": {
                \"Quantity\": 1,
                \"Items\": [{
                    \"Id\": \"S3-${S3_BUCKET}\",
                    \"DomainName\": \"${S3_BUCKET}.s3.amazonaws.com\",
                    \"S3OriginConfig\": {\"OriginAccessIdentity\": \"\"}
                }]
            },
            \"Enabled\": true,
            \"DefaultRootObject\": \"index.html\",
            \"CustomErrorResponses\": {
                \"Quantity\": 1,
                \"Items\": [{
                    \"ErrorCode\": 404,
                    \"ResponsePagePath\": \"/index.html\",
                    \"ResponseCode\": \"200\",
                    \"ErrorCachingMinTTL\": 300
                }]
            },
            \"PriceClass\": \"PriceClass_100\"
        }")
    CF_DIST_ID=$(echo $CF_RESULT | jq -r '.Distribution.Id')
    CF_DOMAIN=$(echo $CF_RESULT | jq -r '.Distribution.DomainName')
else
    CF_DOMAIN=$(aws cloudfront get-distribution --id $CF_DIST_ID --query "Distribution.DomainName" --output text)
fi

echo "CloudFront: ${CF_DOMAIN}"

# ----------------------------------------
# Generate .env
# ----------------------------------------

echo ""
echo "[7/7] Generating .env..."

if [ "$DB_PASSWORD" != "<existing>" ]; then
    DATABASE_URL="postgresql://budget_peace:${DB_PASSWORD}@${RDS_ENDPOINT}:5432/budget_peace?schema=public"
    JWT_SECRET=$(openssl rand -base64 32)
    JWT_REFRESH_SECRET=$(openssl rand -base64 32)

    cat > /tmp/budget-peace-staging.env << EOF
# Budget Peace Staging
# Generated: $(date)
# Node: ${NODE_VERSION}

NODE_ENV=production
PORT=3000

DATABASE_URL=${DATABASE_URL}

JWT_SECRET=${JWT_SECRET}
JWT_REFRESH_SECRET=${JWT_REFRESH_SECRET}
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

CORS_ORIGINS=https://${CF_DOMAIN}

DEFAULT_TIMEZONE=America/Mexico_City
EOF

    echo "Created: /tmp/budget-peace-staging.env"
else
    echo "Using existing .env (DB password unchanged)"
fi

# ----------------------------------------
# Summary
# ----------------------------------------

echo ""
echo "============================================"
echo "DEPLOYMENT COMPLETE"
echo "============================================"
echo ""
echo "URLS:"
echo "  Web: https://${CF_DOMAIN}"
echo "  API: http://${EC2_IP}:3000"
echo ""
echo "RESOURCES:"
echo "  EC2: ${INSTANCE_ID} (${EC2_IP})"
echo "  RDS: ${RDS_ENDPOINT} (private, 7-day backups)"
echo "  S3:  ${S3_BUCKET}"
echo "  CF:  ${CF_DIST_ID}"
echo ""
echo "SECURITY:"
echo "  - RDS only accessible from EC2 (no public)"
echo "  - Deploy user: 'deploy' (non-root)"
echo "  - Node version locked: ${NODE_VERSION}"
echo "  - PM2 auto-starts on reboot"
echo ""
echo "============================================"
echo "NEXT STEPS"
echo "============================================"
echo ""
echo "1. Wait ~2 min for EC2 bootstrap, then deploy code:"
echo ""
echo "   scp -i ~/.ssh/${KEY_NAME}.pem /tmp/budget-peace-staging.env deploy@${EC2_IP}:/opt/budget-peace/.env"
echo "   scp -i ~/.ssh/${KEY_NAME}.pem -r ../backend/* deploy@${EC2_IP}:/opt/budget-peace/"
echo ""
echo "2. SSH in and start the API:"
echo ""
echo "   ssh -i ~/.ssh/${KEY_NAME}.pem deploy@${EC2_IP}"
echo ""
echo "   # On EC2 as deploy user:"
echo "   cd /opt/budget-peace"
echo "   source ~/.nvm/nvm.sh"
echo "   npm ci --only=production"
echo "   npx prisma generate"
echo "   npx prisma migrate deploy"
echo "   npm run build"
echo "   pm2 start npm --name api -- start"
echo "   pm2 save"
echo ""
echo "3. Update web and deploy:"
echo ""
echo "   ./update-web-api-url.sh \"http://${EC2_IP}:3000\""
echo "   ./sync-web.sh"
echo ""
echo "4. Test: https://${CF_DOMAIN}"
echo ""
