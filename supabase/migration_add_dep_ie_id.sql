-- ═══════════════════════════════════════════════════════════════
-- YDEM — Ajout depoussiéreur_ie_id sur installation_equipements
-- À coller dans l'éditeur SQL Supabase et exécuter UNE seule fois.
-- ═══════════════════════════════════════════════════════════════

alter table public.installation_equipements
  add column if not exists depoussiéreur_ie_id uuid
    references public.installation_equipements(id) on delete set null;

-- Index pour les lookups inverses (qui utilise ce dépoussiéreur ?)
create index if not exists idx_ie_dep_ie_id
  on public.installation_equipements(depoussiéreur_ie_id)
  where depoussiéreur_ie_id is not null;
