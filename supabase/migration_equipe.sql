-- GESTION ÉQUIPE — ajout colonnes sur la table users
-- À coller dans Supabase SQL Editor → Run

alter table public.users
  add column if not exists archived            boolean not null default false,
  add column if not exists ghost_worker        boolean not null default false,
  add column if not exists is_demo             boolean not null default false,
  add column if not exists current_worksite_id uuid    references public.worksites(id) on delete set null;

-- Marquer les comptes de démonstration existants
update public.users
set is_demo = true
where email in (
  'admin@ydem.fr',
  'chef@ydem.fr',
  'direction@ydem.fr',
  'op1@ydem.fr',
  'op2@ydem.fr'
);
