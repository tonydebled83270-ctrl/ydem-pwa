-- ═══════════════════════════════════════════════════════════════════
-- MIGRATION PHASE 3 — Qualité
-- À coller dans Supabase Dashboard → SQL Editor → New query → Run
-- ═══════════════════════════════════════════════════════════════════

-- ─── 1. Rend template_id nullable dans checklist_instances ─────────
-- Nécessaire pour les types de chantier personnalisés (checklist
-- embarquée sur l'étape, sans template standard).
alter table public.checklist_instances
  alter column template_id drop not null;

-- ─── 2. Politique RLS pour blocages (si manquante) ────────────────
drop policy if exists "Authenticated read all" on public.blocages;
drop policy if exists "Authenticated write"    on public.blocages;
drop policy if exists "Authenticated update"   on public.blocages;

create policy "Authenticated read all" on public.blocages
  for select using (auth.role() = 'authenticated');
create policy "Authenticated write" on public.blocages
  for insert with check (auth.role() = 'authenticated');
create policy "Authenticated update" on public.blocages
  for update using (auth.role() = 'authenticated');

-- ─── 3. Politique RLS pour reserves (si manquante) ────────────────
drop policy if exists "Authenticated update" on public.reserves;
create policy "Authenticated update" on public.reserves
  for update using (auth.role() = 'authenticated');

-- ─── 4. Colonne comment sur photos (si pas déjà faite) ────────────
alter table public.photos
  add column if not exists comment text;

-- ─── Vérification ─────────────────────────────────────────────────
-- Après exécution, vérifie qu'il n'y a pas d'erreur rouge.
-- Si "column already exists" ou "policy already exists" → normal, ignore.
