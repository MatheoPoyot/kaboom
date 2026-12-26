# Mettre Kaboom en ligne sur kaboom.matheopoyot.fr

Ce guide suit les règles de ton guide « Réinitialisation du VPS PulseHeberg » : Nginx devant, l'app sous PM2 sur `127.0.0.1`, une base et des rôles PostgreSQL rien que pour Kaboom, un dossier dans `/var/www`, les secrets dans un `.env`, et **aucune compilation sur le VPS** (1 Go de RAM).

| Projet | Domaine | Dossier | Port | Base |
|---|---|---|---|---|
| Kaboom | kaboom.matheopoyot.fr | /var/www/kaboom | 3100 | kaboom |

Ajoute cette ligne au registre des projets de ton guide (partie 6.2).

Les commandes `ssh vps …` supposent l'hôte SSH `vps` de la partie 10 du guide. Sinon, remplace `vps` par `matheo@IP_DU_VPS`.

## 1. DNS

Dans l’espace client OVH (ton registraire), zone DNS de `matheopoyot.fr`, ajoute :

| Type | Nom | Valeur |
|---|---|---|
| A | kaboom | l'IPv4 du VPS |
| AAAA | kaboom | l'IPv6 du VPS (seulement si tu en as une) |

```bash
nslookup kaboom.matheopoyot.fr
```

doit renvoyer l'IP du VPS (de quelques minutes à quelques heures).

## 2. Node 24.7 ou plus

Kaboom exécute son TypeScript directement et hache les mots de passe avec l'argon2 intégré à Node :

```bash
ssh vps 'node -v'
```

Il faut `v24.7.0` ou plus récent. Sinon : `sudo apt update && sudo apt upgrade nodejs`.

## 3. Le dossier, la base et les secrets

```bash
ssh vps 'sudo mkdir -p /var/www/kaboom && sudo chown matheo: /var/www/kaboom'
```

```bash
scp deploy/postgres.sql deploy/env.example deploy/env.migrate.example vps:/var/www/kaboom/
```

Sur le VPS (`ssh vps`) :

```bash
sudo -u postgres psql -v ON_ERROR_STOP=1 -f /var/www/kaboom/postgres.sql
```

Deux mots de passe à choisir, en lettres et chiffres seulement (par exemple `openssl rand -hex 24`), tapés dans psql pour ne pas rester dans l'historique :

```bash
sudo -u postgres psql -c '\password kaboom'
```

```bash
sudo -u postgres psql -c '\password kaboom_proprio'
```

Puis les deux fichiers de secrets :

```bash
cd /var/www/kaboom && mv env.example .env && mv env.migrate.example .env.migrate && chmod 600 .env .env.migrate && rm postgres.sql
```

```bash
nano /var/www/kaboom/.env
```

Mets le mot de passe de `kaboom` dans `DATABASE_URL`, puis celui de `kaboom_proprio` dans `.env.migrate`. Le site ne lit jamais `.env.migrate` : seules les migrations s'en servent, avec le rôle qui possède les tables.

## 4. Premier envoi

Depuis ton PC, dans le dossier du projet :

```bash
deploy/deploy.sh
```

Le script lance les tests, compile le front, envoie les fichiers (sans `node_modules`, `.git` ni les `.env`), installe les dépendances de production sur le VPS, joue les migrations et démarre l'app avec PM2. La dernière ligne (`curl`) échoue tant que Nginx et HTTPS ne sont pas en place : c'est normal la première fois.

Vérifie sur le VPS :

```bash
ssh vps 'pm2 ls && curl -s 127.0.0.1:3100/api/health'
```

`{"ok":true,"database":true,…}` : l'app tourne et parle à sa base.

## 5. Nginx et HTTPS

```bash
scp deploy/nginx.conf vps:/tmp/kaboom
```

```bash
ssh vps 'sudo mv /tmp/kaboom /etc/nginx/sites-available/kaboom && sudo ln -sf /etc/nginx/sites-available/kaboom /etc/nginx/sites-enabled/kaboom && sudo nginx -t && sudo systemctl reload nginx'
```

Quand `http://kaboom.matheopoyot.fr` répond, sur le VPS :

```bash
sudo certbot --nginx -d kaboom.matheopoyot.fr
```

Certbot ajoute le HTTPS et la redirection de `http://` vers `https://`. Les WebSockets du jeu passent par `/socket.io/`, déjà prévu dans la config.

## 6. Les e-mails (activation, mot de passe oublié)

Le site remet ses e-mails à un **Postfix en envoi seul** sur le VPS, qui les signe (DKIM) et les livre. Il n'écoute que la machine elle-même : rien à ouvrir dans le pare-feu. Tant que cette étape n'est pas faite, enlève la ligne `SMTP_URL` du `.env` : les liens s'écrivent alors dans `pm2 logs kaboom`.

### Port 25 sortant

```bash
ssh vps 'nc -vz -w 5 gmail-smtp-in.l.google.com 25'
```

« succeeded » : c'est bon. Sinon, demande son ouverture au support de PulseHeberg, ou passe par Brevo (fin de cette partie).

### Postfix et OpenDKIM

```bash
ssh vps 'sudo apt install -y postfix opendkim opendkim-tools'
```

À la question de Postfix : « Site Internet », nom de courrier `matheopoyot.fr`. Puis, depuis ton PC :

```bash
scp deploy/postfix/main.cf deploy/postfix/opendkim.conf vps:/tmp/
```

Sur le VPS :

```bash
grep -v '^#' /tmp/main.cf | grep . | sudo xargs -d '\n' postconf -e
```

```bash
sudo mkdir -p /etc/opendkim/keys/matheopoyot.fr && sudo opendkim-genkey -b 2048 -d matheopoyot.fr -s kaboom1 -D /etc/opendkim/keys/matheopoyot.fr && sudo chown -R opendkim:opendkim /etc/opendkim/keys
```

```bash
sudo mv /tmp/opendkim.conf /etc/opendkim.conf && sudo systemctl restart opendkim postfix && sudo postfix check && ss -ltn | grep -E ':25 |:8891 '
```

Les deux ports doivent écouter sur `127.0.0.1` seulement.

### Les enregistrements DNS des e-mails

| Type | Nom | Valeur |
|---|---|---|
| A | mail | l'IPv4 du VPS |
| TXT | @ | `v=spf1 ip4:<IPv4 du VPS> -all` |
| TXT | kaboom1._domainkey | le contenu entre guillemets de `sudo cat /etc/opendkim/keys/matheopoyot.fr/kaboom1.txt`, mis bout à bout |
| TXT | _dmarc | `v=DMARC1; p=none; rua=mailto:<ton adresse>` |

S'il existe déjà un enregistrement SPF sur `matheopoyot.fr` (par exemple pour ta messagerie), ajoute `ip4:<IPv4 du VPS>` dans le même au lieu d'en créer un second.

Dans l'espace client PulseHeberg, règle le **DNS inverse** (PTR) de l'IP du VPS sur `mail.matheopoyot.fr`. Sans lui, Gmail et Outlook refusent les e-mails.

### Tester

- « Mot de passe oublié ? » avec ton adresse : l'e-mail doit arriver, et pas dans les indésirables.
- Sur [mail-tester.com](https://www.mail-tester.com), crée un compte Kaboom avec l'adresse proposée : vise 9/10.
- Suis le journal : `sudo journalctl -u postfix -f` (une ligne `status=sent` par e-mail livré).

Après deux semaines sans souci, passe DMARC à `p=quarantine`.

### Roue de secours : Brevo

Si Outlook ou Hotmail refusent les e-mails d'une IP de VPS neuve : crée un compte Brevo (gratuit jusqu'à 300 e-mails par jour), déclare le domaine, ajoute ses enregistrements DNS, mets `[smtp-relay.brevo.com]:587 identifiant:clé` dans `/etc/postfix/sasl_passwd` (chmod 600, puis `sudo postmap /etc/postfix/sasl_passwd`), décommente les lignes « Roue de secours » de `deploy/postfix/main.cf` et applique-les avec `postconf -e`. Le site ne change pas.

## 7. Ton rôle de modérateur

Crée ton compte sur le site, active-le, puis :

```bash
ssh vps 'cd /var/www/kaboom && node --env-file=.env src/server/make-admin.ts ton@adresse.fr'
```

Le lien « Modération » apparaît dans la barre du haut.

## 8. Avant d'annoncer le site

- Relis les mentions légales (`/legal`) : éditeur, contact et hébergeur sont les trois constantes en haut de `src/client/screens/Legal.tsx`.
- Une vraie partie depuis 2 ou 3 téléphones en 4G (pas seulement le Wi-Fi) : lobby, réponses, podium, télécommande.
- `free -h` sur le VPS : Kaboom au repos prend environ 100 Mo.

## Mettre à jour

```bash
deploy/deploy.sh
```

Les parties en cours sont sauvegardées avant le redémarrage et reprennent toutes seules. Seul un changement du format des parties (noté dans la PR) en abandonne une qui serait en cours pendant la mise à jour.

## Sauvegardes

Chaque nuit vers 4 h 15, la base (comptes, quiz, images) est copiée dans `/var/backups/kaboom`, gardée 14 jours. À activer une seule fois, sur le VPS (la dernière commande lance tout de suite une première sauvegarde et l'affiche) :

```bash
sudo install -d -o postgres -g postgres -m 700 /var/backups/kaboom && sudo cp /var/www/kaboom/deploy/sauvegarde-kaboom.service /var/www/kaboom/deploy/sauvegarde-kaboom.timer /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable --now sauvegarde-kaboom.timer && sudo systemctl start sauvegarde-kaboom.service && sudo ls -lh /var/backups/kaboom
```

Ces copies sont sur le même disque que le site : elles protègent d'une erreur ou d'une base abîmée, pas de la perte du VPS.

Pour tout restaurer (remplace la base actuelle, tout le monde devra se reconnecter) :

```bash
pm2 stop kaboom && sudo -u postgres pg_restore --clean --if-exists --single-transaction -d kaboom /var/backups/kaboom/kaboom-AAAA-MM-JJ.dump ; pm2 start kaboom
```

## En cas de souci

| Besoin | Commande |
|---|---|
| L'app tourne ? | `ssh vps 'pm2 ls'` |
| Ses erreurs | `ssh vps 'pm2 logs kaboom --lines 50'` |
| Santé (app + base) | `curl https://kaboom.matheopoyot.fr/api/health` |
| Erreurs Nginx | `ssh vps 'sudo tail -n 50 /var/log/nginx/error.log'` |
| E-mails | `ssh vps 'sudo journalctl -u postfix -n 50'` |
