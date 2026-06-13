-- ============================================================
-- YDEM — Schéma de base de données Supabase
-- Colle ce contenu dans l'éditeur SQL de ton projet Supabase
-- (onglet SQL Editor → New query → coller → Run)
-- ============================================================

-- Active l'extension UUID si elle n'est pas déjà là
create extension if not exists "uuid-ossp";

-- ─── Utilisateurs ───────────────────────────────────────────
create table if not exists public.users (
  id         uuid primary key default uuid_generate_v4(),
  email      text unique not null,
  name       text not null,
  initials   text not null,
  role       text not null check (role in ('operator','chef','gestion','admin')),
  pin        text,              -- PIN du chef (4 chiffres)
  created_at timestamptz default now()
);

-- ─── Chantiers ──────────────────────────────────────────────
create table if not exists public.worksites (
  id           uuid primary key default uuid_generate_v4(),
  name         text not null,
  detail       text,
  client       text not null,
  location     text not null,
  paint_system text,
  coats        int,
  status       text not null default 'preparation' check (status in ('preparation','en_cours','termine')),
  created_by   uuid references public.users(id),
  created_at   timestamptz default now()
);

-- ─── Conteneurs (Phase inventaire) ─────────────────────────
create table if not exists public.conteneurs (
  id          uuid primary key default uuid_generate_v4(),
  name        text not null,
  description text,
  created_at  timestamptz default now()
);

create table if not exists public.conteneur_items (
  id           uuid primary key default uuid_generate_v4(),
  conteneur_id uuid not null references public.conteneurs(id) on delete cascade,
  categorie    text not null check (categorie in (
    'sableuse','caisse_outils','spot','flexible',
    'caisse_reparation','piece_detachee','consommable','autre'
  )),
  label        text not null,
  qty          numeric not null default 1,
  unit         text not null default 'u',
  updated_at   timestamptz default now()
);

-- ─── Zones d'un chantier ────────────────────────────────────
create table if not exists public.zones (
  id          uuid primary key default uuid_generate_v4(),
  worksite_id uuid not null references public.worksites(id) on delete cascade,
  name        text not null
);

-- ─── Opérations (6 par chantier) ────────────────────────────
create table if not exists public.operations (
  id             uuid primary key default uuid_generate_v4(),
  worksite_id    uuid not null references public.worksites(id) on delete cascade,
  type           text not null check (type in ('installation','protection','sablage','rincage','peinture','repli')),
  "order"        int not null,
  status         text not null default 'a_venir' check (status in ('a_venir','en_cours','terminee')),
  planned_hours  numeric,
  started_at     timestamptz,
  validated_at   timestamptz,
  validated_by   uuid references public.users(id),
  reopened       boolean not null default false
);

-- ─── Pointages ──────────────────────────────────────────────
create table if not exists public.timeentries (
  id                uuid primary key default uuid_generate_v4(),
  user_id           uuid not null references public.users(id),
  worksite_id       uuid not null references public.worksites(id),
  operation_id      uuid references public.operations(id),
  date              date not null,
  clock_in          time not null,
  clock_out         time,
  pause_min         int default 0,
  source            text not null default 'tablette' check (source in ('tablette','manuelle')),
  server_timestamp  timestamptz default now(),  -- non modifiable par l'app
  corrected_by      uuid references public.users(id),
  corrected_at      timestamptz,
  correction_reason text,                       -- motif obligatoire pour toute correction
  validated_by      uuid references public.users(id),
  validated_at      timestamptz                 -- horodatage validation chef du soir
);

-- Migration Phase inventaire : lien chantier → conteneur
alter table public.worksites add column if not exists conteneur_id uuid references public.conteneurs(id);

-- Migration Phase 2 : ajoute les colonnes si la table existe déjà
alter table public.timeentries add column if not exists correction_reason text;
alter table public.timeentries add column if not exists validated_by      uuid references public.users(id);
alter table public.timeentries add column if not exists validated_at      timestamptz;

-- ─── Modèles de checklists ──────────────────────────────────
create table if not exists public.checklist_templates (
  id             uuid primary key default uuid_generate_v4(),
  scope          text not null check (scope in ('debut_journee','debut_journee_confine','operation')),
  operation_type text,
  items          jsonb not null default '[]',
  defined_by     uuid references public.users(id)
);

-- ─── Instances de checklists (checklists remplies) ──────────
create table if not exists public.checklist_instances (
  id               uuid primary key default uuid_generate_v4(),
  operation_id     uuid references public.operations(id),
  worksite_id      uuid references public.worksites(id),
  date             date,
  template_id      uuid not null references public.checklist_templates(id),
  checked_items    jsonb not null default '{}',
  checked_by       uuid references public.users(id),
  verified_by_chef uuid references public.users(id),
  created_at       timestamptz default now()
);

-- ─── Photos ─────────────────────────────────────────────────
create table if not exists public.photos (
  id           uuid primary key default uuid_generate_v4(),
  operation_id uuid references public.operations(id),
  worksite_id  uuid not null references public.worksites(id),
  type         text not null,   -- ex: 'obligatoire_sablage', 'conseillee', etc.
  url          text not null,   -- URL Supabase Storage
  taken_by     uuid references public.users(id),
  taken_at     timestamptz default now()
);

-- ─── Consommables prévus ────────────────────────────────────
create table if not exists public.consumables_planned (
  id          uuid primary key default uuid_generate_v4(),
  worksite_id uuid not null references public.worksites(id) on delete cascade,
  kind        text not null check (kind in ('abrasif','petit','epi')),
  label       text not null,
  qty_planned numeric not null,
  unit        text not null
);

-- ─── Écarts consommables ────────────────────────────────────
create table if not exists public.consumables_variances (
  id           uuid primary key default uuid_generate_v4(),
  worksite_id  uuid not null references public.worksites(id),
  operation_id uuid references public.operations(id),
  kind         text not null,
  qty_extra    numeric not null,
  reason       text,
  reported_by  uuid references public.users(id),
  at           timestamptz default now()
);

-- ─── Réserves qualité ───────────────────────────────────────
create table if not exists public.reserves (
  id          uuid primary key default uuid_generate_v4(),
  worksite_id uuid not null references public.worksites(id),
  zone_id     uuid references public.zones(id),
  title       text not null,
  photo_url   text,
  severity    text,
  status      text not null default 'ouverte' check (status in ('ouverte','traitee')),
  assigned_to uuid references public.users(id),
  created_by  uuid references public.users(id),
  created_at  timestamptz default now(),
  resolved_at timestamptz
);

-- ─── Signalements opérateurs ────────────────────────────────
create table if not exists public.requests (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid not null references public.users(id),
  worksite_id uuid not null references public.worksites(id),
  level       int not null check (level in (1,2,3)),
  kind        text not null check (kind in ('info','materiel','panne','securite')),
  article     text,
  qty         numeric,
  description text,
  at          timestamptz default now(),
  handled     boolean not null default false
);

-- ─── Mesures techniques (pour Phase future) ─────────────────
create table if not exists public.measurements (
  id           uuid primary key default uuid_generate_v4(),
  operation_id uuid references public.operations(id),
  kind         text not null check (kind in ('SA','rugosite','bresle','temp_air','temp_support','HR','point_rosee','WFT','DFT')),
  value        numeric not null,
  unit         text not null,
  photo_url    text,
  at           timestamptz default now(),
  by           uuid references public.users(id)
);

-- ─── Matériel (pour Phase future) ───────────────────────────
create table if not exists public.equipment (
  id               uuid primary key default uuid_generate_v4(),
  name             text not null,
  type             text not null check (type in ('compresseur','HP','depoussiereur','autre')),
  engine_hours     numeric default 0,
  last_maintenance date,
  next_maintenance date
);

-- ─── Rapports ───────────────────────────────────────────────
create table if not exists public.reports (
  id           uuid primary key default uuid_generate_v4(),
  worksite_id  uuid not null references public.worksites(id),
  kind         text not null check (kind in ('avancement','fin')),
  date         date not null,
  content      jsonb not null default '{}',
  validated_by uuid references public.users(id),
  validated_at timestamptz,
  locked       boolean not null default false  -- immuable une fois true
);

-- ─── Journal immuable ───────────────────────────────────────
create table if not exists public.journal (
  id      uuid primary key default uuid_generate_v4(),
  type    text not null,
  author  uuid references public.users(id),
  role    text not null,
  at      timestamptz default now(),
  action  text not null,
  detail  jsonb default '{}',
  conditions text,
  reason  text
);

-- Interdit les UPDATE et DELETE sur le journal (immuabilité)
create or replace rule journal_no_update as on update to public.journal do instead nothing;
create or replace rule journal_no_delete as on delete to public.journal do instead nothing;

-- ─── Row Level Security (RLS) ───────────────────────────────
-- Active RLS sur toutes les tables
alter table public.conteneurs            enable row level security;
alter table public.conteneur_items       enable row level security;
alter table public.users                 enable row level security;
alter table public.worksites             enable row level security;
alter table public.zones                 enable row level security;
alter table public.operations            enable row level security;
alter table public.timeentries           enable row level security;
alter table public.checklist_templates   enable row level security;
alter table public.checklist_instances   enable row level security;
alter table public.photos                enable row level security;
alter table public.consumables_planned   enable row level security;
alter table public.consumables_variances enable row level security;
alter table public.reserves              enable row level security;
alter table public.requests              enable row level security;
alter table public.measurements          enable row level security;
alter table public.equipment             enable row level security;
alter table public.reports               enable row level security;
alter table public.journal               enable row level security;

-- Politique simple Phase 0 : tout utilisateur authentifié peut tout lire/écrire
-- (à affiner par rôle en Phase 1)
-- drop if exists pour pouvoir relancer le script sans erreur
drop policy if exists "Authenticated read all" on public.conteneurs;
drop policy if exists "Authenticated read all" on public.conteneur_items;
drop policy if exists "Authenticated write"    on public.conteneurs;
drop policy if exists "Authenticated write"    on public.conteneur_items;
drop policy if exists "Authenticated update"   on public.conteneurs;
drop policy if exists "Authenticated update"   on public.conteneur_items;
drop policy if exists "Authenticated delete"   on public.conteneurs;
drop policy if exists "Authenticated delete"   on public.conteneur_items;
drop policy if exists "Authenticated read all" on public.users;
drop policy if exists "Authenticated read all" on public.worksites;
drop policy if exists "Authenticated read all" on public.zones;
drop policy if exists "Authenticated read all" on public.operations;
drop policy if exists "Authenticated read all" on public.timeentries;
drop policy if exists "Authenticated read all" on public.checklist_templates;
drop policy if exists "Authenticated read all" on public.checklist_instances;
drop policy if exists "Authenticated read all" on public.photos;
drop policy if exists "Authenticated read all" on public.consumables_planned;
drop policy if exists "Authenticated read all" on public.consumables_variances;
drop policy if exists "Authenticated read all" on public.reserves;
drop policy if exists "Authenticated read all" on public.requests;
drop policy if exists "Authenticated read all" on public.measurements;
drop policy if exists "Authenticated read all" on public.equipment;
drop policy if exists "Authenticated read all" on public.reports;
drop policy if exists "Authenticated read all" on public.journal;

drop policy if exists "Authenticated write"  on public.worksites;
drop policy if exists "Authenticated write"  on public.operations;
drop policy if exists "Authenticated write"  on public.timeentries;
drop policy if exists "Authenticated write"  on public.checklist_instances;
drop policy if exists "Authenticated write"  on public.photos;
drop policy if exists "Authenticated write"  on public.consumables_variances;
drop policy if exists "Authenticated write"  on public.reserves;
drop policy if exists "Authenticated write"  on public.requests;
drop policy if exists "Authenticated write"  on public.journal;

drop policy if exists "Authenticated update" on public.worksites;
drop policy if exists "Authenticated update" on public.operations;
drop policy if exists "Authenticated update" on public.timeentries;
drop policy if exists "Authenticated update" on public.checklist_instances;
drop policy if exists "Authenticated update" on public.reports;

create policy "Authenticated read all"  on public.conteneurs            for select using (auth.role() = 'authenticated');
create policy "Authenticated read all"  on public.conteneur_items       for select using (auth.role() = 'authenticated');
create policy "Authenticated write"     on public.conteneurs            for insert with check (auth.role() = 'authenticated');
create policy "Authenticated write"     on public.conteneur_items       for insert with check (auth.role() = 'authenticated');
create policy "Authenticated update"    on public.conteneurs            for update using (auth.role() = 'authenticated');
create policy "Authenticated update"    on public.conteneur_items       for update using (auth.role() = 'authenticated');
create policy "Authenticated delete"    on public.conteneur_items       for delete using (auth.role() = 'authenticated');
create policy "Authenticated read all"  on public.users                 for select using (auth.role() = 'authenticated');
create policy "Authenticated read all"  on public.worksites             for select using (auth.role() = 'authenticated');
create policy "Authenticated read all"  on public.zones                 for select using (auth.role() = 'authenticated');
create policy "Authenticated read all"  on public.operations            for select using (auth.role() = 'authenticated');
create policy "Authenticated read all"  on public.timeentries           for select using (auth.role() = 'authenticated');
create policy "Authenticated read all"  on public.checklist_templates   for select using (auth.role() = 'authenticated');
create policy "Authenticated read all"  on public.checklist_instances   for select using (auth.role() = 'authenticated');
create policy "Authenticated read all"  on public.photos                for select using (auth.role() = 'authenticated');
create policy "Authenticated read all"  on public.consumables_planned   for select using (auth.role() = 'authenticated');
create policy "Authenticated read all"  on public.consumables_variances for select using (auth.role() = 'authenticated');
create policy "Authenticated read all"  on public.reserves              for select using (auth.role() = 'authenticated');
create policy "Authenticated read all"  on public.requests              for select using (auth.role() = 'authenticated');
create policy "Authenticated read all"  on public.measurements          for select using (auth.role() = 'authenticated');
create policy "Authenticated read all"  on public.equipment             for select using (auth.role() = 'authenticated');
create policy "Authenticated read all"  on public.reports               for select using (auth.role() = 'authenticated');
create policy "Authenticated read all"  on public.journal               for select using (auth.role() = 'authenticated');

-- INSERT
create policy "Authenticated write"  on public.worksites             for insert with check (auth.role() = 'authenticated');
create policy "Authenticated write"  on public.operations            for insert with check (auth.role() = 'authenticated');
create policy "Authenticated write"  on public.timeentries           for insert with check (auth.role() = 'authenticated');
create policy "Authenticated write"  on public.checklist_instances   for insert with check (auth.role() = 'authenticated');
create policy "Authenticated write"  on public.photos                for insert with check (auth.role() = 'authenticated');
create policy "Authenticated write"  on public.consumables_variances for insert with check (auth.role() = 'authenticated');
create policy "Authenticated write"  on public.reserves              for insert with check (auth.role() = 'authenticated');
create policy "Authenticated write"  on public.requests              for insert with check (auth.role() = 'authenticated');
create policy "Authenticated write"  on public.journal               for insert with check (auth.role() = 'authenticated');

-- INSERT consommables_planned (Phase 4)
drop policy if exists "Authenticated write" on public.consumables_planned;
create policy "Authenticated write" on public.consumables_planned for insert with check (auth.role() = 'authenticated');

-- UPDATE
drop policy if exists "Authenticated update" on public.reserves;
drop policy if exists "Authenticated update" on public.requests;
create policy "Authenticated update" on public.worksites           for update using (auth.role() = 'authenticated');
create policy "Authenticated update" on public.operations          for update using (auth.role() = 'authenticated');
create policy "Authenticated update" on public.timeentries         for update using (auth.role() = 'authenticated');
create policy "Authenticated update" on public.checklist_instances for update using (auth.role() = 'authenticated');
create policy "Authenticated update" on public.reports             for update using (auth.role() = 'authenticated');
create policy "Authenticated update" on public.reserves            for update using (auth.role() = 'authenticated');
create policy "Authenticated update" on public.requests            for update using (auth.role() = 'authenticated');

-- ─── Politiques Storage (bucket "photos") ───────────────────
-- À lancer APRÈS avoir créé le bucket "photos" dans l'interface Storage
drop policy if exists "Authenticated upload photos" on storage.objects;
drop policy if exists "Public read photos"          on storage.objects;

create policy "Authenticated upload photos"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'photos');

create policy "Public read photos"
  on storage.objects for select
  using (bucket_id = 'photos');
