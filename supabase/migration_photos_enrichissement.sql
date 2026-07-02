-- ============================================================
-- YDEM — Enrichissement table photos (Lot F)
-- légende libre + flag visible_client pour le rapport
-- ============================================================

ALTER TABLE public.photos
  ADD COLUMN IF NOT EXISTS legende         text,
  ADD COLUMN IF NOT EXISTS visible_client  boolean NOT NULL DEFAULT false;

-- Index pour filtrer rapidement les photos du rapport client
CREATE INDEX IF NOT EXISTS idx_photos_visible_client
  ON public.photos(worksite_id, visible_client)
  WHERE visible_client = true;
