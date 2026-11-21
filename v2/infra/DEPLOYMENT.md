# Professional AWS Free-Tier Deployment Guide

This setup runs your complete production stack on an **AWS EC2 instance** using Docker Compose and automatic Let's Encrypt SSL via Caddy.

---

## 1. Launch AWS EC2 Instance (12-Month Free Tier)

1. Go to **AWS Console → EC2 → Launch Instance**.
2. **Name**: `vizibble-prod`
3. **AMI**: Ubuntu Server 24.04 LTS (x86_64 or ARM64)
4. **Instance Type**:
   - `t3.micro` (1 GB RAM, free for 12 months) OR
   - `t4g.small` (2 GB RAM, ARM64 free tier promotion)
5. **Key pair**: Create and download your `.pem` key (e.g. `vizibble-key.pem`).
6. **Network / Security Group**:
   - Allow **SSH (22)** from your IP
   - Allow **HTTP (80)** from anywhere (0.0.0.0/0)
   - Allow **HTTPS (443)** from anywhere (0.0.0.0/0)
7. **Storage**: Set root volume to **30 GB gp3** (30 GB is 100% free under AWS Free Tier).

---

## 2. Server Initial Setup & Swap (Prevents Out-Of-Memory)

Connect to your EC2 instance:

```bash
ssh -i vizibble-key.pem ubuntu@<YOUR-EC2-PUBLIC-IP>
```

Add a 2GB swap file (essential for smooth builds and Docker stability on 1GB instances):

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

Install Docker & Bun:

```bash
sudo apt update && sudo apt install -y git curl unzip
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu
newgrp docker
```

---

## 3. Clone Repository & Configure Environment

Clone your project to `/opt/vizibble`:

```bash
sudo mkdir -p /opt/vizibble && sudo chown -R ubuntu:ubuntu /opt/vizibble
git clone < YOUR-GITHUB-REPO-URL > /opt/vizibble
cd /opt/vizibble/infra
cp .env.example .env
nano .env
```

Fill in your `.env`:

- `DOMAIN`: `app.yourdomain.com` (point an A-record on Cloudflare / Route53 to your EC2 Public IP)
- `PUBLIC_URL`: `https://app.yourdomain.com`
- `BETTER_AUTH_SECRET`: Generate with `openssl rand -base64 32`
- `POSTGRES_PASSWORD`: Strong random password
- `SMTP_*`: Your transactional email provider credentials

---

## 4. Launch Production Stack

```bash
docker compose up -d --build
```

Caddy will automatically provision a valid HTTPS certificate from Let's Encrypt.

---

## 5. Automated GitHub Actions CI/CD

In your GitHub repository, go to **Settings → Secrets and variables → Actions** and add:

- `EC2_HOST`: Your EC2 public IP or domain
- `EC2_USER`: `ubuntu`
- `EC2_SSH_KEY`: Content of your `.pem` private key

Whenever you push to `main`, GitHub Actions will:

1. Run format, linting, and TypeScript checks across `server` and `client`.
2. Connect to your EC2 server, pull latest changes, rebuild containers, and restart with zero downtime.
