#!/usr/bin/env bash
# Déploie Kaboom depuis ton PC (WSL) : tests et build ici, le VPS ne fait qu'installer et redémarrer.
#   deploy/deploy.sh            (hôte SSH « vps », voir la partie 10 de ton guide du VPS)
#   VPS=matheo@1.2.3.4 deploy/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."
VPS="${VPS:-vps}"
DIR=/var/www/kaboom

# Le VPS n'a qu'1 Go de RAM : on ne compile jamais là-bas.
npm ci
npm run typecheck
npm test
npm run build

# Tout sauf les dépendances, le dépôt et les secrets (le .env du serveur reste en place).
rsync -az --delete \
  --exclude node_modules --exclude .git --exclude '.env*' --exclude design-system --exclude test --exclude scripts \
  ./ "$VPS:$DIR/"

# Dépendances de production, migrations avec le rôle propriétaire, puis redémarrage sans couper les parties :
# le serveur sauvegarde les parties en cours avant de s'arrêter et les reprend au démarrage.
ssh "$VPS" "cd $DIR && npm ci --omit=dev && node --env-file=.env.migrate src/server/migrate.ts && (pm2 reload kaboom || pm2 start deploy/ecosystem.config.cjs) && pm2 save"

# Vérification : l'API répond et la base aussi.
sleep 2
curl -fsS https://kaboom.matheopoyot.fr/api/health && echo " ← Kaboom est en ligne"
