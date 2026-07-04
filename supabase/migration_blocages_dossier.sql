-- ============================================================
-- YDEM — Dossier blocage légal complet (Lot C)
-- photo au moment du blocage + note + photo de résolution
-- ============================================================

ALTER TABLE public.blocages
  ADD COLUMN IF NOT EXISTS photo_url             text,
  ADD COLUMN IF NOT EXISTS resolution_note       text,
  ADD COLUMN IF NOT EXISTS resolution_photo_url  text;
