-- ============================================================
-- YDEM — Enrichissement résolution des réserves (Lot E)
-- Photo de preuve + note de résolution
-- ============================================================

ALTER TABLE public.reserves
  ADD COLUMN IF NOT EXISTS resolution_photo_url text,
  ADD COLUMN IF NOT EXISTS resolution_note       text;
