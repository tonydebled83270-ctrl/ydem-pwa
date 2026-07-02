-- ============================================================
-- YDEM — Ajout resolved_by sur la table reserves
-- Qui a traité la réserve (traçabilité)
-- ============================================================

ALTER TABLE public.reserves
  ADD COLUMN IF NOT EXISTS resolved_by uuid REFERENCES public.users(id) ON DELETE SET NULL;

-- Index pour accélérer les requêtes par résolveur
CREATE INDEX IF NOT EXISTS idx_reserves_resolved_by ON public.reserves(resolved_by);
