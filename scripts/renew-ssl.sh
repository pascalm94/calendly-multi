#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
# renew-ssl.sh — Forcer le renouvellement du certificat et recharger Nginx
#
# Le renouvellement automatique est déjà géré par le service 'certbot' dans
# docker-compose.prod.yml (toutes les 12h via --webroot).
# Utilisez ce script pour forcer un renouvellement manuel, ou ajoutez-le
# à un cron de l'hôte pour recharger Nginx après chaque renouvellement.
#
# Exemple crontab (recharge Nginx chaque nuit à 3h) :
#   0 3 * * * /chemin/vers/scripts/renew-ssl.sh >> /var/log/renew-ssl.log 2>&1
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

DOMAIN=$(grep '^DOMAIN=' .env.prod | cut -d= -f2 | tr -d ' \r')

echo "[$(date '+%Y-%m-%d %H:%M:%S')] Renouvellement du certificat pour $DOMAIN..."

docker compose -f docker-compose.prod.yml --env-file .env.prod exec certbot \
  certbot renew --webroot -w /var/www/certbot --quiet

echo "[$(date '+%Y-%m-%d %H:%M:%S')] Rechargement de Nginx..."
docker compose -f docker-compose.prod.yml exec frontend nginx -s reload

echo "[$(date '+%Y-%m-%d %H:%M:%S')] Terminé."
