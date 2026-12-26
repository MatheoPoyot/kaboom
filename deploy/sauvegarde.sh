#!/bin/sh
# Sauvegarde nocturne de la base, lancée par sauvegarde-kaboom.timer sous l'utilisateur postgres.
# 14 jours restent sur le VPS. Les parties en cours, les connexions et les liens d'e-mail n'y sont pas :
# ils ne servent à rien dans une restauration, et la page /legal promet que rien n'est gardé d'une partie.
set -eu
umask 077

dossier=/var/backups/kaboom
fichier="$dossier/kaboom-$(date +%F).dump"

# shortcut: copie sur le même disque, à envoyer hors du VPS (restic) pour survivre à sa perte
pg_dump --format=custom --exclude-table-data=rooms --exclude-table-data=sessions --exclude-table-data=tokens --file="$fichier.tmp" kaboom
mv "$fichier.tmp" "$fichier"
find "$dossier" -name 'kaboom-*.dump' -mtime +14 -delete
