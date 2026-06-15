-- AGENCES INTÉRIM — À coller dans Supabase SQL Editor → Run

-- 1. Table des agences d'intérim
create table if not exists public.agences (
  id            uuid primary key default uuid_generate_v4(),
  name          text not null,
  contact_email text,
  created_at    timestamptz default now()
);

alter table public.agences enable row level security;
create policy "Authenticated read"  on public.agences for select using (auth.role() = 'authenticated');
create policy "Authenticated write" on public.agences for all    using (auth.role() = 'authenticated');

-- 2. Rattacher un utilisateur à une agence (null = permanent YDEM)
alter table public.users
  add column if not exists agence_id uuid references public.agences(id) on delete set null;

-- 3. Données de démo — 2 agences exemple (à supprimer en production)
insert into public.agences (name, contact_email) values
  ('Alfa Intérim',    'alfa@exemple.fr'),
  ('Proman Marseille', 'proman13@exemple.fr')
on conflict do nothing;
