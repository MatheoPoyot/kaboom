-- Lot 2 : comptes animateurs, quiz, sauvegarde des parties en cours.
-- Les changements suivants vont dans de nouveaux fichiers numérotés.

CREATE TABLE users (
  id serial PRIMARY KEY,
  email text NOT NULL UNIQUE, -- toujours en minuscules
  name text NOT NULL,
  password text NOT NULL, -- argon2id, paramètres rangés dans l'empreinte
  lang text NOT NULL DEFAULT 'fr' CHECK (lang IN ('fr', 'en')), -- langue des e-mails
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  token text PRIMARY KEY, -- empreinte SHA-256 du jeton du cookie
  user_id int NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);

-- Liens envoyés par e-mail : seule l'empreinte du jeton est gardée, un lien ne sert qu'une fois.
CREATE TABLE tokens (
  hash text PRIMARY KEY,
  user_id int NOT NULL REFERENCES users ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('verify', 'reset')),
  data text, -- inscription : nom et mot de passe de l'inscription d'où vient le lien
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);
CREATE INDEX tokens_user ON tokens (user_id);

CREATE TABLE quizzes (
  id text PRIMARY KEY, -- 11 caractères aléatoires (base64url)
  owner_id int NOT NULL REFERENCES users ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  lang text NOT NULL CHECK (lang IN ('fr', 'en')),
  questions jsonb NOT NULL, -- nettoyées par cleanQuiz (src/shared/quiz.ts)
  plays int NOT NULL DEFAULT 0, -- parties allées jusqu'au podium
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX quizzes_owner ON quizzes (owner_id, updated_at DESC);

-- Parties en cours, pour survivre à un redémarrage. Effacées à la fin de la partie (rien n'est gardé).
CREATE TABLE rooms (
  pin text PRIMARY KEY,
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
