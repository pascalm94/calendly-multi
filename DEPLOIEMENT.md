# Guide de déploiement — Cadendly

## Prérequis

- Serveur Linux avec Docker et Docker Compose installés
- Un nom de domaine pointant vers l'IP du serveur
- Ports **80** et **443** ouverts dans le pare-feu
- Credentials Google OAuth (Google Cloud Console)

---

## 1. Configurer les variables d'environnement

Copier et remplir le fichier de configuration :

```bash
cp .env.prod .env.prod.local  # optionnel : garder le template vierge
nano .env.prod
```

Variables à renseigner :

| Variable | Description | Commande de génération |
|---|---|---|
| `POSTGRES_PASSWORD` | Mot de passe PostgreSQL | mot de passe fort |
| `REDIS_PASSWORD` | Mot de passe Redis | mot de passe fort |
| `GOOGLE_CLIENT_ID` | OAuth Google | [console.cloud.google.com](https://console.cloud.google.com/apis/credentials) |
| `GOOGLE_CLIENT_SECRET` | OAuth Google | idem |
| `GOOGLE_REDIRECT_URI` | `https://votre-domaine.com/api/auth/google/callback` | — |
| `JWT_SECRET` | Clé JWT (min. 64 chars) | `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"` |
| `ENCRYPTION_KEY` | Clé de chiffrement (64 hex) | `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `FRONTEND_URL` | `https://votre-domaine.com` | — |
| `DOMAIN` | `votre-domaine.com` (sans https://) | — |
| `LETSENCRYPT_EMAIL` | Email pour Let's Encrypt | — |

---

## 2. Configurer Google OAuth

Dans la [Google Cloud Console](https://console.cloud.google.com/apis/credentials) :

1. Créer un projet (ou en sélectionner un existant)
2. Activer l'API **Google Calendar**
3. Créer des identifiants **OAuth 2.0** (type : Application Web)
4. Ajouter l'URI de redirection autorisée :
   ```
   https://votre-domaine.com/api/auth/google/callback
   ```
5. Copier le **Client ID** et le **Client Secret** dans `.env.prod`

---

## 3. Vérifier le DNS

Le domaine doit pointer vers l'IP du serveur avant de lancer Certbot :

```bash
dig +short votre-domaine.com
# Doit retourner l'IP publique du serveur
```

---

## 4. Première mise en production (avec SSL)

Lancer le script d'initialisation SSL — **une seule fois** :

```bash
./scripts/init-ssl.sh
```

Ce script :
1. Vérifie la configuration
2. Obtient le certificat Let's Encrypt via Certbot (mode standalone, port 80 temporaire)
3. Build les images Docker et démarre toute la stack
4. Recharge Nginx avec le certificat HTTPS

L'application est ensuite disponible sur `https://votre-domaine.com`.

---

## 5. Commandes courantes

### Voir l'état des services
```bash
docker compose -f docker-compose.prod.yml ps
```

### Voir les logs
```bash
# Tous les services
docker compose -f docker-compose.prod.yml logs -f

# Un service spécifique
docker compose -f docker-compose.prod.yml logs -f backend
docker compose -f docker-compose.prod.yml logs -f frontend
```

### Redémarrer un service
```bash
docker compose -f docker-compose.prod.yml restart backend
```

### Mettre à jour l'application (nouveau déploiement)
```bash
git pull
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```

### Arrêter la stack
```bash
docker compose -f docker-compose.prod.yml down
```

### Arrêter et supprimer les volumes (⚠️ supprime les données)
```bash
docker compose -f docker-compose.prod.yml down -v
```

---

## 6. Renouvellement SSL

Le certificat Let's Encrypt est valable **90 jours**. Le service `certbot` dans docker-compose tente un renouvellement automatique toutes les **12 heures** (le renouvellement n'est effectif qu'à partir de 30 jours avant expiration).

### Renouvellement manuel
```bash
./scripts/renew-ssl.sh
```

### Optionnel : cron sur l'hôte pour recharger Nginx après renouvellement
```bash
crontab -e
# Ajouter :
0 3 * * * /chemin/absolu/vers/scripts/renew-ssl.sh >> /var/log/renew-ssl.log 2>&1
```

---

## 7. Structure des services Docker

```
┌─────────────────────────────────────────────┐
│                  Internet                   │
└──────────────────────┬──────────────────────┘
                       │ :80 / :443
              ┌────────▼────────┐
              │  Nginx (frontend)│  React SPA + proxy /api
              └────────┬────────┘
                       │ http://backend:3001
              ┌────────▼────────┐
              │    Backend      │  Express + Prisma
              └────┬───────┬────┘
                   │       │
        ┌──────────▼─┐  ┌──▼──────────┐
        │ PostgreSQL  │  │    Redis    │
        └─────────────┘  └────────────┘

  Certbot (service séparé) — renouvellement toutes les 12h
```

---

## 8. Sécurité

- Ne jamais committer `.env.prod` dans git (déjà dans `.gitignore`)
- Régénérer `JWT_SECRET` et `ENCRYPTION_KEY` si compromis (entraîne la déconnexion de tous les utilisateurs)
- Restreindre l'accès SSH au serveur par clé uniquement (`PasswordAuthentication no` dans `/etc/ssh/sshd_config`)
- Garder Docker et les images à jour régulièrement
