#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
# init-ssl.sh — Obtenir le premier certificat Let's Encrypt
#
# À exécuter UNE SEULE FOIS, avant le premier `docker compose up`.
# Prérequis :
#   - Le domaine DNS pointe déjà vers ce serveur
#   - Le fichier .env.prod est rempli (DOMAIN et LETSENCRYPT_EMAIL)
#   - Le port 80 est libre sur l'hôte
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

# ── Charger les variables depuis .env.prod ────────────────────────────────────
if [ ! -f .env.prod ]; then
  echo "ERREUR : fichier .env.prod introuvable. Lancez ce script depuis la racine du projet."
  exit 1
fi

DOMAIN=$(grep '^DOMAIN=' .env.prod | cut -d= -f2 | tr -d ' \r')
EMAIL=$(grep '^LETSENCRYPT_EMAIL=' .env.prod | cut -d= -f2 | tr -d ' \r')

if [ -z "$DOMAIN" ] || [ "$DOMAIN" = "votre-domaine.com" ]; then
  echo "ERREUR : DOMAIN n'est pas configuré dans .env.prod"
  exit 1
fi
if [ -z "$EMAIL" ] || [ "$EMAIL" = "votre-email@exemple.com" ]; then
  echo "ERREUR : LETSENCRYPT_EMAIL n'est pas configuré dans .env.prod"
  exit 1
fi

echo ""
echo "═══════════════════════════════════════════════════"
echo "   Initialisation SSL pour : $DOMAIN"
echo "   Email Let's Encrypt     : $EMAIL"
echo "═══════════════════════════════════════════════════"
echo ""

# ── Vérifier que le port 80 est libre ────────────────────────────────────────
if lsof -Pi :80 -sTCP:LISTEN -t >/dev/null 2>&1; then
  echo "ERREUR : Le port 80 est déjà utilisé. Arrêtez le service qui l'occupe avant de continuer."
  exit 1
fi

# ── Étape 1 : Obtenir le certificat (mode standalone) ────────────────────────
echo "[1/3] Obtention du certificat Let's Encrypt..."
echo "      (Certbot démarre temporairement sur le port 80)"
echo ""

docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm \
  -p 80:80 \
  --entrypoint certbot \
  certbot certonly \
    --standalone \
    --email "$EMAIL" \
    --agree-tos \
    --no-eff-email \
    --rsa-key-size 4096 \
    -d "$DOMAIN"

echo ""
echo "[2/3] Démarrage de la stack complète (build inclus)..."
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build

echo ""
echo "[3/3] Rechargement de Nginx pour activer le certificat..."
# Attendre que Nginx soit prêt
sleep 10
docker compose -f docker-compose.prod.yml exec frontend nginx -s reload

echo ""
echo "═══════════════════════════════════════════════════"
echo "   Terminé ! Votre app est disponible sur :"
echo "   https://$DOMAIN"
echo ""
echo "   Le certificat se renouvelle automatiquement"
echo "   toutes les 12h via le service 'certbot'."
echo "   Après chaque renouvellement, rechargez Nginx :"
echo "   ./scripts/renew-ssl.sh"
echo "═══════════════════════════════════════════════════"
