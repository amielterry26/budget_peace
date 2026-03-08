# Budget Peace - Arcane Standard EC2 Deployment

Simple, boring, reliable staging. EC2 + RDS + S3/CloudFront.

## Architecture

```
┌─────────────────┐      ┌─────────────────┐      ┌──────────────────────┐
│   CloudFront    │      │   CloudFront    │      │        EC2           │
│   (Web HTTPS)   │      │   (API HTTPS)   │─────▶│  deploy user (nvm)   │
│        │        │      │   (proxy)       │      │  Node 20.11.0 + PM2  │
│   S3 Bucket     │      └─────────────────┘      │       :3000          │
│  (static web)   │                               │         │            │
└─────────────────┘                               │   RDS Postgres       │
                                                  │  (private, backups)  │
                                                  └──────────────────────┘
```

## Current Live URLs

| Resource | URL |
|----------|-----|
| Web (HTTPS) | https://d3ao9e90zjjhvm.cloudfront.net |
| API (HTTPS) | https://dfzq0x0fakl9y.cloudfront.net |
| EC2 (HTTP) | http://18.236.250.233:3000 (internal) |

## Design Principles

- **Locked Node version** - nvm with explicit version (20.11.0)
- **PM2 auto-restart** - survives EC2 reboots
- **Private RDS** - only accessible from EC2 security group
- **Dedicated deploy user** - non-root, SSH + sudo
- **Automated backups** - 7-day RDS snapshots

## Deploy (First Time)

```bash
cd /Users/dev2/Desktop/Finance-App/infra
./deploy-staging.sh
```

Creates:
- EC2 t3.micro (Amazon Linux 2023, nvm, Node 20.11.0, PM2)
- RDS db.t3.micro (Postgres 15, private, 7-day backups)
- S3 bucket + CloudFront
- Security groups (RDS locked to EC2 SG)

## After Deploy Script

Wait ~2 minutes for EC2 user-data to complete, then:

### 1. Copy .env and code

```bash
# Copy .env
scp -i ~/.ssh/budget-peace-staging.pem \
    /tmp/budget-peace-staging.env \
    deploy@<EC2_IP>:/opt/budget-peace/.env

# Copy backend code
scp -i ~/.ssh/budget-peace-staging.pem -r \
    ../backend/* \
    deploy@<EC2_IP>:/opt/budget-peace/
```

### 2. SSH and start API

```bash
ssh -i ~/.ssh/budget-peace-staging.pem deploy@<EC2_IP>

# On EC2:
cd /opt/budget-peace
source ~/.nvm/nvm.sh
npm ci --only=production
npx prisma generate
npx prisma migrate deploy
npm run build
pm2 start npm --name api -- start
pm2 save
```

### 3. Deploy web

```bash
./update-web-api-url.sh "http://<EC2_IP>:3000"
./sync-web.sh
```

### 4. Test

Open `https://<cloudfront-domain>` in browser.

## Updating

### API code

```bash
./deploy-api.sh
```

### Web files

```bash
./sync-web.sh
```

## SSH Access

```bash
# As deploy user (recommended)
ssh -i ~/.ssh/budget-peace-staging.pem deploy@<EC2_IP>

# View logs
pm2 logs api

# Restart API
pm2 restart api

# Check Node version
node --version  # should be 20.11.0
```

## Verify PM2 Survives Reboot

```bash
# Reboot EC2
aws ec2 reboot-instances --instance-ids <INSTANCE_ID>

# Wait 2 min, then check
ssh -i ~/.ssh/budget-peace-staging.pem deploy@<EC2_IP> "pm2 list"
# API should be running
```

## Security Notes

- RDS has no public access (security group locked to EC2 SG)
- Database migrations run from EC2 (already has access)
- No need to temporarily open RDS to your IP
- Deploy user is non-root with sudo access
- App runs as deploy user, not root

## Cost

| Resource | Monthly |
|----------|---------|
| EC2 t3.micro | ~$8 |
| RDS db.t3.micro | ~$15 |
| S3 + CloudFront | ~$1 |
| **Total** | **~$24/month** |

## Future: Domain Migration

Once you purchase a domain, replace API CloudFront with nginx + certbot:

```bash
# On EC2:
sudo dnf install nginx certbot python3-certbot-nginx -y

# Configure nginx as reverse proxy to PM2 (port 3000)
# /etc/nginx/conf.d/api.conf:
# server {
#     server_name api.yourdomain.com;
#     location / {
#         proxy_pass http://127.0.0.1:3000;
#         proxy_http_version 1.1;
#         proxy_set_header Upgrade $http_upgrade;
#         proxy_set_header Connection 'upgrade';
#         proxy_set_header Host $host;
#         proxy_set_header X-Real-IP $remote_addr;
#         proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
#         proxy_set_header X-Forwarded-Proto $scheme;
#         proxy_cache_bypass $http_upgrade;
#     }
# }

# Get SSL cert
sudo certbot --nginx -d api.yourdomain.com

# Then:
# 1. Point api.yourdomain.com DNS to EC2 public IP
# 2. Update web/js/api.js API_BASE to https://api.yourdomain.com
# 3. Update CORS_ORIGINS in .env
# 4. Delete the API CloudFront distribution (no longer needed)
```

This eliminates CloudFront cost for API and gives you a proper domain-based setup.

---

## Cleanup

```bash
# EC2
aws ec2 terminate-instances --instance-ids <INSTANCE_ID>

# RDS (destroys data!)
aws rds delete-db-instance --db-instance-identifier budget-peace-staging-db --skip-final-snapshot

# S3
aws s3 rb s3://budget-peace-web-staging-<ACCOUNT_ID> --force

# CloudFront (disable in console first)

# Security groups
aws ec2 delete-security-group --group-name budget-peace-staging-api-sg
aws ec2 delete-security-group --group-name budget-peace-staging-rds-sg

# SSH key
aws ec2 delete-key-pair --key-name budget-peace-staging
rm ~/.ssh/budget-peace-staging.pem
```
