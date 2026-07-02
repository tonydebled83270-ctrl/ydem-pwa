-- ============================================================
-- YDEM — Ajout photo_url sur la table requests
-- Permet aux opérateurs de joindre une photo à un signalement
-- ============================================================

ALTER TABLE public.requests
  ADD COLUMN IF NOT EXISTS photo_url text;
