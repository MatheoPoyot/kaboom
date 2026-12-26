-- Images des réponses. En base plutôt que sur le disque : elles suivent les sauvegardes, et un déploiement
-- (rsync --delete) ne peut pas les effacer. Les quiz y font référence par leur identifiant (questions[].answers[].image).
CREATE TABLE images (
  id text PRIMARY KEY, -- 11 caractères aléatoires (base64url)
  -- le compte peut disparaître alors qu'un autre animateur a copié le quiz : l'image reste tant qu'un quiz s'en sert
  owner_id int REFERENCES users ON DELETE SET NULL,
  data bytea NOT NULL, -- JPEG réduit par le navigateur, 200 Ko au plus
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX images_owner ON images (owner_id);
