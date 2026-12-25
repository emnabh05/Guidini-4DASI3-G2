BEGIN;
SELECT pg_advisory_xact_lock(7087);

CREATE TABLE IF NOT EXISTS notifications_invitation (
    event_id TEXT PRIMARY KEY,
    invitation_id BIGINT,
    mission_id BIGINT NOT NULL,
    professionnel_id BIGINT NOT NULL,
    cree_le TIMESTAMP WITH TIME ZONE NOT NULL,
    lue_le TIMESTAMP WITH TIME ZONE
);

ALTER TABLE notifications_invitation ADD COLUMN IF NOT EXISTS event_id TEXT;
ALTER TABLE notifications_invitation ADD COLUMN IF NOT EXISTS type TEXT NOT NULL DEFAULT 'INVITATION_SENT';
ALTER TABLE notifications_invitation ADD COLUMN IF NOT EXISTS titre TEXT NOT NULL DEFAULT 'Nouvelle invitation';
ALTER TABLE notifications_invitation ADD COLUMN IF NOT EXISTS message TEXT NOT NULL DEFAULT 'Vous avez reçu une invitation pour une mission.';
-- Notifications de MS2 (produits et offres) : pas de mission, mais une ressource.
ALTER TABLE notifications_invitation ALTER COLUMN mission_id DROP NOT NULL;
ALTER TABLE notifications_invitation ADD COLUMN IF NOT EXISTS resource_type TEXT;
ALTER TABLE notifications_invitation ADD COLUMN IF NOT EXISTS resource_id BIGINT;
UPDATE notifications_invitation SET event_id = 'invitation:' || invitation_id WHERE event_id IS NULL;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'notifications_invitation'::regclass
               AND contype = 'p' AND pg_get_constraintdef(oid) = 'PRIMARY KEY (invitation_id)') THEN
        ALTER TABLE notifications_invitation DROP CONSTRAINT notifications_invitation_pkey;
        ALTER TABLE notifications_invitation ADD PRIMARY KEY (event_id);
        ALTER TABLE notifications_invitation ALTER COLUMN invitation_id DROP NOT NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_notifications_invitation_destinataire
    ON notifications_invitation (professionnel_id, cree_le DESC, invitation_id DESC);

-- Réclamations : une réclamation par auteur (id MS1), et l'historique de ses statuts pour le suivi.
CREATE TABLE IF NOT EXISTS reclamations (
    id BIGSERIAL PRIMARY KEY,
    auteur_id BIGINT NOT NULL,
    auteur_role TEXT,
    sujet TEXT NOT NULL,
    description TEXT NOT NULL,
    categorie TEXT NOT NULL DEFAULT 'AUTRE',
    statut TEXT NOT NULL DEFAULT 'OUVERTE'
        CHECK (statut IN ('OUVERTE', 'EN_COURS', 'RESOLUE', 'REJETEE')),
    reponse TEXT,
    traitee_par BIGINT,
    cree_le TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    maj_le TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_reclamations_auteur ON reclamations (auteur_id, cree_le DESC);
CREATE INDEX IF NOT EXISTS idx_reclamations_statut ON reclamations (statut, cree_le DESC);

CREATE TABLE IF NOT EXISTS reclamations_historique (
    id BIGSERIAL PRIMARY KEY,
    reclamation_id BIGINT NOT NULL REFERENCES reclamations (id) ON DELETE CASCADE,
    ancien_statut TEXT,
    nouveau_statut TEXT NOT NULL,
    commentaire TEXT,
    auteur_id BIGINT NOT NULL,
    cree_le TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_reclamations_historique ON reclamations_historique (reclamation_id, cree_le);

-- Priorité, élément concerné, annulation par l'auteur et pièces jointes.
ALTER TABLE reclamations ADD COLUMN IF NOT EXISTS priorite TEXT NOT NULL DEFAULT 'NORMALE';
ALTER TABLE reclamations ADD COLUMN IF NOT EXISTS concerne TEXT;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'reclamations'::regclass
                   AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%ANNULEE%') THEN
        ALTER TABLE reclamations DROP CONSTRAINT IF EXISTS reclamations_statut_check;
        ALTER TABLE reclamations ADD CONSTRAINT reclamations_statut_check
            CHECK (statut IN ('OUVERTE', 'EN_COURS', 'RESOLUE', 'REJETEE', 'ANNULEE'));
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS reclamations_pieces (
    id BIGSERIAL PRIMARY KEY,
    reclamation_id BIGINT NOT NULL REFERENCES reclamations (id) ON DELETE CASCADE,
    nom TEXT NOT NULL,
    type TEXT NOT NULL,
    taille INTEGER NOT NULL,
    contenu BYTEA NOT NULL,
    cree_le TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_reclamations_pieces ON reclamations_pieces (reclamation_id, id);

CREATE TABLE IF NOT EXISTS conflits (
    id BIGSERIAL PRIMARY KEY,
    plaignant_id BIGINT NOT NULL CHECK (plaignant_id > 0),
    plaignant_role TEXT NOT NULL,
    defendeur_id BIGINT NOT NULL CHECK (defendeur_id > 0 AND defendeur_id <> plaignant_id),
    type TEXT NOT NULL CHECK (type IN ('RESERVATION', 'PAIEMENT', 'PRESTATION', 'ANNULATION', 'COMPORTEMENT', 'AUTRE')),
    reference_type TEXT CHECK (reference_type IN ('RESERVATION', 'PRODUIT', 'OFFRE', 'MISSION')),
    reference_id BIGINT CHECK (reference_id > 0),
    objet TEXT NOT NULL CHECK (char_length(objet) BETWEEN 3 AND 150),
    description TEXT NOT NULL CHECK (char_length(description) BETWEEN 10 AND 4000),
    statut TEXT NOT NULL DEFAULT 'OUVERT' CHECK (statut IN ('OUVERT', 'EN_MEDIATION', 'RESOLU', 'REJETE', 'RETIRE')),
    decision_admin TEXT,
    mediateur_id BIGINT,
    cree_le TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    maj_le TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK ((reference_type IS NULL) = (reference_id IS NULL)),
    CHECK (statut NOT IN ('RESOLU', 'REJETE') OR NULLIF(btrim(decision_admin), '') IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_conflits_plaignant ON conflits (plaignant_id, cree_le DESC);
CREATE INDEX IF NOT EXISTS idx_conflits_defendeur ON conflits (defendeur_id, cree_le DESC);
CREATE INDEX IF NOT EXISTS idx_conflits_statut ON conflits (statut, cree_le DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_conflits_actif_unique
    ON conflits (plaignant_id, defendeur_id, COALESCE(reference_type, ''), COALESCE(reference_id, 0))
    WHERE statut IN ('OUVERT', 'EN_MEDIATION');

CREATE TABLE IF NOT EXISTS conflits_messages (
    id BIGSERIAL PRIMARY KEY,
    conflit_id BIGINT NOT NULL REFERENCES conflits (id) ON DELETE CASCADE,
    auteur_id BIGINT NOT NULL,
    auteur_role TEXT NOT NULL,
    contenu TEXT NOT NULL CHECK (char_length(contenu) BETWEEN 1 AND 2000),
    cree_le TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_conflits_messages ON conflits_messages (conflit_id, cree_le, id);

CREATE TABLE IF NOT EXISTS conflits_historique (
    id BIGSERIAL PRIMARY KEY,
    conflit_id BIGINT NOT NULL REFERENCES conflits (id) ON DELETE CASCADE,
    ancien_statut TEXT,
    nouveau_statut TEXT NOT NULL,
    commentaire TEXT,
    auteur_id BIGINT NOT NULL,
    cree_le TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_conflits_historique ON conflits_historique (conflit_id, cree_le, id);
COMMIT;
