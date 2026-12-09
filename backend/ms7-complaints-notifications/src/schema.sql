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
COMMIT;
