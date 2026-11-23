-- À jouer une seule fois sur le VPS :
--   sudo -u postgres psql -v ON_ERROR_STOP=1 -f /var/www/kaboom/deploy/postgres.sql
-- puis donner un mot de passe à chaque rôle (jamais dans une commande, qui resterait dans l'historique) :
--   sudo -u postgres psql -c '\password kaboom' && sudo -u postgres psql -c '\password kaboom_proprio'
--
-- Deux rôles :
--   kaboom_proprio possède les tables : seules les migrations s'en servent (fichier .env.migrate) ;
--   kaboom est le site : il lit et écrit les données, mais ne peut ni supprimer ni modifier une table.

CREATE ROLE kaboom_proprio LOGIN;
CREATE ROLE kaboom LOGIN;
CREATE DATABASE kaboom OWNER kaboom_proprio ENCODING 'UTF8' TEMPLATE template0;

\connect kaboom

REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO kaboom_proprio;
GRANT USAGE ON SCHEMA public TO kaboom;
ALTER DEFAULT PRIVILEGES FOR ROLE kaboom_proprio IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO kaboom;
ALTER DEFAULT PRIVILEGES FOR ROLE kaboom_proprio IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO kaboom;

-- Garde-fous : une requête ou une transaction oubliée ne bloque pas la base.
ALTER ROLE kaboom SET statement_timeout = '5s';
ALTER ROLE kaboom SET idle_in_transaction_session_timeout = '10s';
