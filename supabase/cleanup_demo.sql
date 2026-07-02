-- ============================================================
-- YDEM — Nettoyage des données de démonstration
-- À exécuter dans Supabase Dashboard → SQL Editor
-- ⚠️  IRRÉVERSIBLE — ne lancer qu'une seule fois avant la mise en prod
-- ============================================================

-- 1. Données liées au chantier de démo
DELETE FROM public.journal
WHERE detail->>'chantier' IS NOT NULL
  AND (detail->>'chantier') IN (
    SELECT name FROM public.worksites WHERE id = 'aaaaaaaa-0000-0000-0000-000000000001'
  );
DELETE FROM public.blocages            WHERE worksite_id = 'aaaaaaaa-0000-0000-0000-000000000001';
DELETE FROM public.requests            WHERE worksite_id = 'aaaaaaaa-0000-0000-0000-000000000001';
DELETE FROM public.reserves            WHERE worksite_id = 'aaaaaaaa-0000-0000-0000-000000000001';
DELETE FROM public.photos              WHERE worksite_id = 'aaaaaaaa-0000-0000-0000-000000000001';
DELETE FROM public.checklist_instances WHERE worksite_id = 'aaaaaaaa-0000-0000-0000-000000000001';
DELETE FROM public.timeentries         WHERE worksite_id = 'aaaaaaaa-0000-0000-0000-000000000001';
DELETE FROM public.consumables_variances WHERE worksite_id = 'aaaaaaaa-0000-0000-0000-000000000001';
DELETE FROM public.consumables_planned   WHERE worksite_id = 'aaaaaaaa-0000-0000-0000-000000000001';
DELETE FROM public.operations          WHERE worksite_id = 'aaaaaaaa-0000-0000-0000-000000000001';
DELETE FROM public.worksites           WHERE id = 'aaaaaaaa-0000-0000-0000-000000000001';

-- 2. Profils utilisateurs de démo (table publique)
DELETE FROM public.users
WHERE email IN ('admin@ydem.fr','chef@ydem.fr','direction@ydem.fr','op1@ydem.fr','op2@ydem.fr');

-- 3. Comptes authentification de démo
DELETE FROM auth.users
WHERE email IN ('admin@ydem.fr','chef@ydem.fr','direction@ydem.fr','op1@ydem.fr','op2@ydem.fr');

-- ✅ Les checklist_templates (cccccccc-...) sont CONSERVÉS : ce sont les procédures terrain réelles.
-- ✅ Crée maintenant les vrais comptes depuis Authentication > Users dans le dashboard Supabase.
