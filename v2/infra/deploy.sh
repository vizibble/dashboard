#!/usr/bin/env bash
# Puts one version of the app live, and brings the last one back if it does not come up.
# The CI/CD workflow runs this on the server: deploy.sh <commit> <commit live before>, registry token on stdin.
set -euo pipefail
cd "$(dirname "$0")"

version=$1
previous=$2
registry=ghcr.io/vizibble/dashboard
backups=$HOME/vizibble-backups
domain=$(sed -n 's/^DOMAIN=//p' .env)

start() {
  # The database image is ours too, but only changes with its Dockerfile.
  sudo docker compose build --quiet postgres < /dev/null \
    && sudo docker compose up -d --no-build --remove-orphans --wait --wait-timeout 180 web api worker < /dev/null \
    && curl --fail --silent --show-error --output /dev/null --retry 10 --retry-delay 3 --retry-all-errors \
      --resolve "$domain:443:127.0.0.1" "https://$domain/api/v2/auth/ok"
}

restore() {
  git checkout --quiet --detach "$previous"
}

# Nothing live has changed until the containers are replaced below.
trap restore ERR

sudo docker login ghcr.io --username vizibble --password-stdin > /dev/null
trap 'sudo docker logout ghcr.io > /dev/null' EXIT
for name in server web; do
  sudo docker pull --quiet "$registry-$name:$version"
done

echo "Backing up the database"
(umask 077 && mkdir -p "$backups")
backup=$backups/before-${version:0:7}-$(date +%Y%m%d-%H%M%S).sql.gz
(umask 077 && sudo docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' < /dev/null | gzip > "$backup")
# Keep the last 10.
find "$backups" -name 'before-*.sql.gz' -printf '%T@ %p\n' | sort -rn | tail -n +11 | cut -d' ' -f2- | xargs -r rm --

for name in server web; do
  sudo docker tag "vizibble-$name:latest" "vizibble-$name:previous"
  sudo docker tag "$registry-$name:$version" "vizibble-$name:latest"
  sudo docker rmi "$registry-$name:$version" > /dev/null
done

trap - ERR
if ! start; then
  sudo docker compose logs --tail 40 migrate api worker web || true
  echo "::error::$version did not come up. Going back to $previous."
  restore
  for name in server web; do
    sudo docker tag "vizibble-$name:previous" "vizibble-$name:latest"
  done
  start || echo "::error::The previous version did not come up either. The backup is $backup"
  exit 1
fi

sudo docker image prune -f > /dev/null
sudo docker builder prune -f --max-used-space 2GB > /dev/null
echo "Live: $version"
