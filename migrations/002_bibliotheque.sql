-- Lot 5 : bibliothèque publique et modération.

ALTER TABLE quizzes
  ADD COLUMN visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'link', 'public')),
  ADD COLUMN subject text NOT NULL DEFAULT 'general',
  ADD COLUMN level text NOT NULL DEFAULT 'all',
  -- titre et description sans accents ni ponctuation, pour la recherche (calculés par l'application)
  ADD COLUMN search text NOT NULL DEFAULT '',
  -- aucun problème bloquant : seuls ces quiz apparaissent dans la bibliothèque
  ADD COLUMN playable boolean NOT NULL DEFAULT false,
  -- masqué par un modérateur, ou automatiquement après 3 signalements d'adresses différentes
  ADD COLUMN hidden_at timestamptz;
CREATE INDEX quizzes_library ON quizzes (plays DESC) WHERE visibility = 'public' AND playable AND hidden_at IS NULL;

ALTER TABLE users
  ADD COLUMN admin boolean NOT NULL DEFAULT false,
  ADD COLUMN banned_at timestamptz;

-- « J'aime » des animateurs connectés, pour le tri par popularité.
CREATE TABLE likes (
  user_id int NOT NULL REFERENCES users ON DELETE CASCADE,
  quiz_id text NOT NULL REFERENCES quizzes ON DELETE CASCADE,
  PRIMARY KEY (user_id, quiz_id)
);
CREATE INDEX likes_quiz ON likes (quiz_id);

-- Signalements, possibles sans compte. L'adresse IP sert à compter les signaleurs différents.
CREATE TABLE reports (
  id serial PRIMARY KEY,
  quiz_id text NOT NULL REFERENCES quizzes ON DELETE CASCADE,
  reason text NOT NULL CHECK (reason IN ('inappropriate', 'wrong', 'spam', 'other')),
  details text NOT NULL DEFAULT '',
  ip text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  handled_at timestamptz
);
CREATE INDEX reports_pending ON reports (quiz_id) WHERE handled_at IS NULL;
