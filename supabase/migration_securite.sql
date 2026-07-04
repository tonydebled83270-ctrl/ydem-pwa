-- ============================================================
-- YDEM — Corrections de sécurité (Priorité 1)
-- À exécuter APRÈS migration_complete.sql
-- ============================================================

-- ── 1. Fonction de vérification PIN côté serveur ─────────────
-- SECURITY DEFINER : s'exécute avec les droits postgres,
-- le PIN ne quitte jamais la base de données.
CREATE OR REPLACE FUNCTION public.verify_pin(p_user_id uuid, p_pin text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.users
    WHERE id = p_user_id AND pin = p_pin
  );
END;
$$;

-- Accessible aux utilisateurs authentifiés
GRANT EXECUTE ON FUNCTION public.verify_pin(uuid, text) TO authenticated;

-- ── 2. Journal immuable (append-only) ────────────────────────
-- Supprime la politique permissive héritée de migration_complete.sql
DROP POLICY IF EXISTS "acces_authentifie" ON public.journal;

-- Lecture : tout le monde (authentifié)
CREATE POLICY "journal_select"
  ON public.journal FOR SELECT
  TO authenticated
  USING (true);

-- Écriture : tout le monde (authentifié) — normal pour un append-only
CREATE POLICY "journal_insert"
  ON public.journal FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- UPDATE et DELETE : aucune politique → bloqués par défaut (RLS actif)

-- ── 3. Timeentries validées protégées ────────────────────────
-- Une fois validated_at est rempli, personne ne peut modifier l'entrée
-- (sauf si validated_at est NULL = entrée non encore validée)
DROP POLICY IF EXISTS "acces_authentifie" ON public.timeentries;

CREATE POLICY "timeentries_select"
  ON public.timeentries FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "timeentries_insert"
  ON public.timeentries FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- UPDATE uniquement sur les entrées non encore validées
CREATE POLICY "timeentries_update"
  ON public.timeentries FOR UPDATE
  TO authenticated
  USING (validated_at IS NULL)
  WITH CHECK (validated_at IS NULL);

-- DELETE uniquement sur les entrées non validées
CREATE POLICY "timeentries_delete"
  ON public.timeentries FOR DELETE
  TO authenticated
  USING (validated_at IS NULL);
