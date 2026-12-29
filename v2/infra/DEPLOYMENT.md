# Production Deployment on AWS EC2

This guide deploys the **v2 application** to one Ubuntu EC2 server with Docker Compose. Caddy serves the web app, proxies API traffic, and obtains HTTPS certificates automatically. PostgreSQL/TimescaleDB and Redis run in private Docker networks.

The commands below assume:

- The GitHub repository is cloned to `/opt/vizibble`.
- The production branch is `main`.
- The app files are under `/opt/vizibble/v2`.
- The EC2 login user is `ubuntu`.

Replace example domains, repository URLs, and values with your own.

## Before you begin

Have these ready:

- An AWS account and a domain name you control.
- Read access to this Git repository from the EC2 server.
- SMTP credentials for sending sign-in, invitation, and report emails.
- A Cloudflare R2 bucket, S3 API credentials, and a public HTTPS domain for uploaded images.

**Instance recommendation:** 2 vCPUs, 2 GiB RAM, and a 20 GiB gp3 disk are enough to start, for example an ARM `t4g.small`. Add the swap file from step 2, because images are built on the server. Watch disk use: telemetry is compressed after 7 days but never deleted. Any other VPS provider with the same size works too. A 1 GiB “free tier” instance is not a reliable production target. AWS pricing and free-tier eligibility vary; check current charges before creating resources. An Elastic IP/public IPv4 address may also incur charges.

## 1. Create the EC2 instance and point your domain to it

1. Launch an Ubuntu Server 24.04 LTS instance. Either x86-64 or ARM64 is supported by the Docker images.
2. Select a key pair and keep the private key somewhere safe.
3. Create a security group with only these inbound rules:

   | Port    | Source                                           | Purpose                           |
   | ------- | ------------------------------------------------ | --------------------------------- |
   | TCP 22  | Your IP address                                  | SSH administration                |
   | TCP 80  | Anywhere (`0.0.0.0/0`, and `::/0` if using IPv6) | HTTP and Let's Encrypt validation |
   | TCP 443 | Anywhere (`0.0.0.0/0`, and `::/0` if using IPv6) | HTTPS web traffic                 |

   Do **not** expose ports 3000, 5432, or 6379 publicly. The production Compose file does not publish these ports.

4. Allocate an Elastic IP if you need the address to remain stable after stopping or replacing the instance, and associate it with the instance.
5. In your DNS provider, create an `A` record for the app hostname (for example, `app.example.com`) pointing to the instance's public or Elastic IP. If using IPv6, create an `AAAA` record only when IPv6 is configured and reachable.

Before continuing, confirm the hostname resolves to this server and that inbound TCP 80 and 443 can reach it. Caddy needs this to obtain a trusted HTTPS certificate.

## 2. Connect and install Docker

From your computer, connect with the private key you created:

```bash
ssh -i /path/to/your-key.pem ubuntu@YOUR_SERVER_IP
```

Install Docker Engine and the Compose plugin from Docker's Ubuntu repository:

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl git
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
  -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}") stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io \
  docker-buildx-plugin docker-compose-plugin
sudo docker run --rm hello-world
```

The application and its dependencies are built into Docker images, so you do not need to install Bun or PostgreSQL on the EC2 host.

Add a 2 GiB swap file so image builds cannot run a small server out of memory:

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## 3. Clone the repository and create the production environment file

```bash
sudo mkdir -p /opt/vizibble
sudo chown ubuntu:ubuntu /opt/vizibble
git clone --branch main YOUR_REPOSITORY_URL /opt/vizibble
cd /opt/vizibble/v2/infra
cp .env.example .env
chmod 600 .env
nano .env
```

For a private repository, configure a read-only deploy key or other secure Git authentication on the server. Do not put an access token in the clone URL.

The `v2/.gitignore` excludes `infra/.env`. Keep this file on the server only; never commit it or share its secrets.

### Set the required values

Edit `infra/.env` and set the following:

| Variable(s)                                                                                    | What to enter                                                                                                                                                                                                                      |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DOMAIN`                                                                                       | Hostname only, such as `app.example.com` (no `https://` or trailing slash).                                                                                                                                                        |
| `PUBLIC_URL`                                                                                   | Full site origin, such as `https://app.example.com`. It must use the same hostname as `DOMAIN`.                                                                                                                                    |
| `BETTER_AUTH_SECRET`                                                                           | A new, private random secret. Generate one with `openssl rand -base64 32`.                                                                                                                                                         |
| `POSTGRES_USER`, `POSTGRES_DB`                                                                 | Keep the example values or choose your own.                                                                                                                                                                                        |
| `POSTGRES_PASSWORD`                                                                            | A strong, unique password. `openssl rand -hex 32` creates a URL-safe value.                                                                                                                                                        |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`             | Your email provider's SMTP settings. These are required for the server to start. For port 587, `SMTP_SECURE=false` is typical; follow your provider's instructions. Example sender: `SMTP_FROM="Vizibble <no-reply@example.com>"`. |
| `IMAGE_STORAGE_DRIVER`                                                                         | Keep `r2` in production.                                                                                                                                                                                                           |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL` | Your Cloudflare R2 account, bucket, bucket-scoped S3 credentials, and public HTTPS base URL.                                                                                                                                       |
| `AI_INTEGRATIONS_ENABLED`                                                                      | Keep `false` unless you have configured the optional AI integration.                                                                                                                                                               |
| `WHATSAPP_ENABLED`                                                                             | Keep `false` unless you have configured the optional WhatsApp assistant.                                                                                                                                                           |

Generate secrets on the server and paste the output into `.env`; do not reuse development or example secrets:

```bash
openssl rand -base64 32
openssl rand -hex 32
```

Keep the sample values for optional settings unless you are enabling those features. If you enable Google sign-in, configure the OAuth callback as:

```text
https://app.example.com/api/v2/auth/callback/google
```

### Configure image uploads

Create an R2 bucket and an S3 API token with object read/write access scoped to that bucket. Attach a public custom domain to the bucket, then set `R2_PUBLIC_URL` to its HTTPS base URL (for example, `https://images.example.com`).

The API uses the R2 credentials server-side only. Uploaded JPEG, PNG, and WebP files (up to 8 MB) are resized and stored as WebP for the app and JPEG for email compatibility. The public domain must allow email recipients' clients to load the images. Production requires R2; local disk storage is for development and is not a production fallback.

## 4. Validate the configuration and start the app

Run these commands from `/opt/vizibble/v2/infra` so Compose reads the correct `.env` file:

```bash
sudo docker compose config --quiet
sudo docker compose up -d --build
```

The first build may take several minutes. The `migrate` service runs database migrations before the API and worker start. Background jobs (emails, alerts, reports) run in the `worker` container. Caddy requests a trusted certificate automatically when the DNS and firewall checks above are correct.

Check service status:

```bash
sudo docker compose ps
```

PostgreSQL and Redis should become healthy, the API should become healthy, and the web container should be running. The one-shot `migrate` container should finish with exit code 0; it is expected to show as exited after a successful migration.

Check the public site and API health endpoint:

```bash
curl --fail --show-error https://app.example.com/
curl --fail --show-error https://app.example.com/api/v2/auth/ok
```

Replace `app.example.com` with your hostname. Open the site in a browser and verify sign-in, email delivery, and an image upload before inviting users.

## 5. View logs and troubleshoot

Run from `/opt/vizibble/v2/infra`:

```bash
sudo docker compose logs --tail=100 web api worker migrate
sudo docker compose logs --tail=100 postgres redis
```

To follow logs as they arrive, add `--follow` and press **Ctrl+C** to stop following.

| Symptom                            | Check                                                                                                                                                                                              |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HTTPS certificate is not issued    | Confirm `DOMAIN` is only the hostname, DNS points to this instance, inbound TCP 80 and 443 are open, and no other service is using those ports. Inspect `sudo docker compose logs --tail=100 web`. |
| API or worker does not start       | Inspect `api`, `worker`, and `migrate` logs. Verify required SMTP values and `BETTER_AUTH_SECRET` are set.                                                                                         |
| Migration failed                   | Inspect `sudo docker compose logs migrate`. The API and worker wait for successful migrations.                                                                                                     |
| Image upload fails                 | Verify all five `R2_*` values, the token's bucket permissions, and that `R2_PUBLIC_URL` is a valid HTTPS public domain.                                                                            |
| Email is not delivered             | Verify SMTP host, port, secure mode, username, password, sender address, and your provider's domain verification.                                                                                  |
| Site is slow or containers restart | Check `free -h`, `df -h`, and `sudo docker compose ps`; increase instance memory or disk if needed.                                                                                                |

## 6. Deploy updates by hand

Pushing to `main` does this for you (see [Automatic deployment](#automatic-deployment-with-github-actions)). To do it by hand, Docker Compose builds and starts the images on the server. Updating containers can briefly interrupt requests; this setup does not provide zero-downtime deployments.

```bash
cd /opt/vizibble
git switch main
git pull --ff-only origin main
cd /opt/vizibble/v2/infra
sudo docker compose up -d --build --remove-orphans
sudo docker image prune -f
sudo docker builder prune -f --max-used-space 2GB
sudo docker compose ps
```

Compose runs pending database migrations before restarting the API and worker. Review the migration and service logs after each update:

```bash
sudo docker compose logs --tail=100 migrate api worker
```

Do not run `docker compose down -v`: the `-v` option deletes the database volume.

## 7. Back up the database

The PostgreSQL data volume survives normal container recreation, but it is still on the EC2 disk. It is not a backup. Create regular backups and copy them off the instance:

```bash
mkdir -p "$HOME/vizibble-backups"
chmod 700 "$HOME/vizibble-backups"
sudo docker compose exec -T postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' \
  > "$HOME/vizibble-backups/vizibble-$(date +%F).sql"
```

Run this from `/opt/vizibble/v2/infra`. Protect backup files as sensitive data, store copies outside the EC2 instance, and test restoring a backup before relying on it.

## Automatic deployment with GitHub Actions

The [CI/CD workflow](../../.github/workflows/ci-cd.yml) runs on every pull request and every push to `main` that touches `v2/` (mobile excluded):

1. **Check**: format, lint and types for each package, side by side.
2. **Test**: every migration on an empty database, then the server tests.
3. **Build**: the server and web images, on GitHub. On `main` they go to the GitHub container registry, named after the commit.
4. **Deploy** (`main` only, when all of the above pass): [deploy.sh](deploy.sh) backs up the database to `~/vizibble-backups` (last 10 kept), starts the new images and checks that the site answers. If it does not, the version before comes back and the run fails.

**Go back to an earlier version:** Actions > _v2 - Check and deploy_ > Run workflow, and enter the full SHA of a commit this workflow deployed before. This changes the app only. Migrations are never undone, so keep them compatible with the version before, or restore the backup made before that deploy.

Complete steps 1 to 4 first, then add two repository secrets under **Settings > Secrets and variables > Actions**:

| Secret              | Value                                                  |
| ------------------- | ------------------------------------------------------ |
| `LIGHTSAIL_HOST`    | The server's static IP address                         |
| `LIGHTSAIL_SSH_KEY` | The full private key of a key pair used only to deploy |

If the server is replaced, also put its new public host key (`/etc/ssh/ssh_host_ed25519_key.pub`) in the workflow's `HOST_KEY`.

GitHub's runners do not have fixed IP addresses, so TCP 22 must be open to all addresses. Keep password login disabled (the Ubuntu default) so only keys work.

### Lightsail instead of EC2

The $12 Lightsail plan (2 GB RAM, 2 vCPUs, 60 GB SSD) with Ubuntu 24.04 fits this app. Follow the same steps, using a Lightsail static IP in place of an Elastic IP and the instance's **Networking** tab in place of a security group. Open TCP 22, 80, and 443.
