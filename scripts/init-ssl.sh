#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
# deploy.sh — Démarrer la stack Calendly-Claude
#
# Le SSL est géré automatiquement par Traefik (résolveur mytlschallenge).
# Prérequis :
#   - Le domaine DNS pointe vers ce serveur
#   - Le fichier .env.prod est rempli
#   - Le stack n8n (Traefik) est démarré
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

if [ ! -f .env.prod ]; then
  echo "ERREUR : fichier .env.prod introuvable. Lancez ce script depuis la racine du projet."
  exit 1
fi

DOMAIN=$(grep '^DOMAIN=' .env.prod | cut -d= -f2 | tr -d ' \r')

echo ""
echo "═══════════════════════════════════════════════════"
echo "   Déploiement Calendly-Claude"
echo "   Domaine : $DOMAIN"
echo "═══════════════════════════════════════════════════"
echo ""

docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build

echo ""
echo "═══════════════════════════════════════════════════"
echo "   Terminé ! Traefik gère le SSL automatiquement."
echo "   Votre app sera disponible sur :"
echo "   https://$DOMAIN"
echo ""
echo "   (Le certificat Let's Encrypt peut prendre"
echo "    quelques secondes à être émis au 1er démarrage)"
echo "═══════════════════════════════════════════════════"
