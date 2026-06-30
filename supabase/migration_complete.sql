-- ═══════════════════════════════════════════════════════════════════════════
-- YDEM — Migration complète et définitive
-- Version consolidée de toutes les migrations précédentes + module Installation
--
-- INSTRUCTIONS :
--   1. Dans Supabase SQL Editor, colle et exécute d'abord CE BLOC pour tout effacer :
--
--        drop schema public cascade;
--        create schema public;
--        grant usage  on schema public to postgres, anon, authenticated, service_role;
--        grant all    on schema public to postgres, anon, authenticated, service_role;
--
--   2. Puis colle et exécute CE FICHIER en entier.
--   3. Enfin, exécute seed.sql pour les données de démo.
--
-- Ce fichier est IDEMPOTENT : tu peux le relancer sans erreur.
-- ═══════════════════════════════════════════════════════════════════════════

create extension if not exists "uuid-ossp";

-- Permissions de base sur le schéma public (indispensable après un reset)
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables    to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;

-- ═══════════════════════════════════════════════════════════════════════════
-- SECTION 1 — TABLES PRINCIPALES
-- ═══════════════════════════════════════════════════════════════════════════

-- ── Agences d'intérim ────────────────────────────────────────────────────
create table if not exists public.agences (
  id            uuid primary key default uuid_generate_v4(),
  name          text not null,
  contact_email text,
  created_at    timestamptz default now()
);

-- ── Utilisateurs ─────────────────────────────────────────────────────────
create table if not exists public.users (
  id                   uuid primary key default uuid_generate_v4(),
  email                text unique not null,
  name                 text not null,
  initials             text not null,
  role                 text not null check (role in ('operator','chef','gestion','admin')),
  pin                  text,
  agence_id            uuid references public.agences(id) on delete set null,
  archived             boolean not null default false,
  ghost_worker         boolean not null default false,
  is_demo              boolean not null default false,
  current_worksite_id  uuid,    -- FK ajoutée après création de worksites
  created_at           timestamptz default now()
);

-- ── Types de chantier (modèles personnalisés) ────────────────────────────
create table if not exists public.worksite_types (
  id                      uuid primary key default uuid_generate_v4(),
  name                    text not null,
  description             text,
  steps                   jsonb not null default '[]',
  checklist_debut         jsonb not null default '[]',
  checklist_debut_confine jsonb not null default '[]',
  created_at              timestamptz default now(),
  created_by              uuid references public.users(id)
);

-- ── Chantiers ────────────────────────────────────────────────────────────
create table if not exists public.worksites (
  id               uuid primary key default uuid_generate_v4(),
  name             text not null,
  detail           text,
  client           text not null,
  location         text not null,
  paint_system     text,
  paint_spec       text,
  coats            int,
  status           text not null default 'preparation'
                     check (status in ('preparation','en_cours','termine')),
  created_by       uuid references public.users(id),
  conteneur_id     uuid,    -- FK ajoutée après conteneurs
  assigned_chef_id uuid references public.users(id),
  worksite_type_id uuid references public.worksite_types(id) on delete set null,
  created_at       timestamptz default now()
);

-- FK différée (évite les références circulaires) — sans erreur si déjà existante
do $$ begin
  alter table public.users
    add constraint fk_users_worksite
    foreign key (current_worksite_id)
    references public.worksites(id)
    on delete set null not valid;
exception when duplicate_object then null;
end $$;

-- ── Conteneurs ───────────────────────────────────────────────────────────
create table if not exists public.conteneurs (
  id          uuid primary key default uuid_generate_v4(),
  name        text not null,
  description text,
  created_at  timestamptz default now()
);

do $$ begin
  alter table public.worksites
    add constraint fk_worksites_conteneur
    foreign key (conteneur_id)
    references public.conteneurs(id)
    not valid;
exception when duplicate_object then null;
end $$;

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
  etat         text not null default 'ok' check (etat in ('ok','panne','usure')),
  updated_at   timestamptz default now()
);

-- ── Zones d'un chantier ──────────────────────────────────────────────────
create table if not exists public.zones (
  id          uuid primary key default uuid_generate_v4(),
  worksite_id uuid not null references public.worksites(id) on delete cascade,
  name        text not null
);

-- ── Opérations (6 par chantier) ──────────────────────────────────────────
create table if not exists public.operations (
  id                         uuid primary key default uuid_generate_v4(),
  worksite_id                uuid not null references public.worksites(id) on delete cascade,
  type                       text not null,
  "order"                    int not null,
  status                     text not null default 'a_venir'
                               check (status in ('a_venir','en_cours','terminee')),
  planned_hours              numeric,
  planned_days               numeric,
  initial_planned_hours      numeric,
  initial_planned_days       numeric,
  started_at                 timestamptz,
  validated_at               timestamptz,
  validated_by               uuid references public.users(id),
  reopened                   boolean not null default false,
  custom_label               text,
  step_checklist             jsonb,
  step_checklist_debut       jsonb,
  step_checklist_debut_confine jsonb
);

-- ── Pointages ────────────────────────────────────────────────────────────
create table if not exists public.timeentries (
  id                uuid primary key default uuid_generate_v4(),
  user_id           uuid not null references public.users(id),
  worksite_id       uuid not null references public.worksites(id),
  operation_id      uuid references public.operations(id),
  date              date not null,
  clock_in          time not null,
  clock_out         time,
  pause_min         int default 0,
  source            text not null default 'tablette'
                      check (source in ('tablette','manuelle')),
  server_timestamp  timestamptz not null default now(),
  corrected_by      uuid references public.users(id),
  corrected_at      timestamptz,
  correction_reason text,
  validated_by      uuid references public.users(id),
  validated_at      timestamptz
);

-- Trigger : server_timestamp non modifiable après INSERT
create or replace function public.protect_server_timestamp()
returns trigger language plpgsql as $$
begin
  new.server_timestamp := old.server_timestamp;
  return new;
end;
$$;

drop trigger if exists lock_server_timestamp on public.timeentries;
create trigger lock_server_timestamp
  before update on public.timeentries
  for each row
  execute function public.protect_server_timestamp();

-- ── Blocages chantier ────────────────────────────────────────────────────
create table if not exists public.blocages (
  id          uuid primary key default uuid_generate_v4(),
  worksite_id uuid not null references public.worksites(id) on delete cascade,
  type        text not null check (type in (
                'acces_refuse','chaudronnerie','hygrometrie',
                'ventilation','echafaudage','materiel','autre'
              )),
  description text,
  photo_url   text,
  started_at  timestamptz not null default now(),
  resolved_at timestamptz,
  reported_by uuid references public.users(id),
  resolved_by uuid references public.users(id),
  created_at  timestamptz not null default now()
);

-- ── Modèles de checklists ─────────────────────────────────────────────────
create table if not exists public.checklist_templates (
  id             uuid primary key default uuid_generate_v4(),
  scope          text not null check (scope in ('debut_journee','debut_journee_confine','operation')),
  operation_type text,
  items          jsonb not null default '[]',
  defined_by     uuid references public.users(id)
);

-- ── Instances de checklists (remplies) ───────────────────────────────────
create table if not exists public.checklist_instances (
  id               uuid primary key default uuid_generate_v4(),
  operation_id     uuid references public.operations(id),
  worksite_id      uuid references public.worksites(id),
  date             date,
  template_id      uuid references public.checklist_templates(id),  -- nullable pour checklists embarquées
  checked_items    jsonb not null default '{}',
  checked_by       uuid references public.users(id),
  verified_by_chef uuid references public.users(id),
  created_at       timestamptz default now()
);

-- ── Photos ───────────────────────────────────────────────────────────────
create table if not exists public.photos (
  id           uuid primary key default uuid_generate_v4(),
  operation_id uuid references public.operations(id),
  worksite_id  uuid not null references public.worksites(id),
  type         text not null,
  url          text not null,
  comment      text,
  taken_by     uuid references public.users(id),
  taken_at     timestamptz default now()
);

-- ── Consommables prévus ───────────────────────────────────────────────────
create table if not exists public.consumables_planned (
  id          uuid primary key default uuid_generate_v4(),
  worksite_id uuid not null references public.worksites(id) on delete cascade,
  kind        text not null check (kind in ('abrasif','petit','epi')),
  label       text not null,
  qty_planned numeric not null,
  unit        text not null
);

-- ── Écarts consommables ───────────────────────────────────────────────────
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

-- ── Réapprovisionnements ─────────────────────────────────────────────────
create table if not exists public.consumables_reappros (
  id          uuid primary key default uuid_generate_v4(),
  worksite_id uuid not null references public.worksites(id) on delete cascade,
  kind        text not null check (kind in ('abrasif','petit','epi')),
  qty         numeric not null,
  unit        text not null,
  note        text,
  reported_by uuid references public.users(id),
  created_at  timestamptz default now()
);

-- ── Réserves qualité ─────────────────────────────────────────────────────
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

-- ── Signalements opérateurs ───────────────────────────────────────────────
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

-- ── Mesures techniques (module futur) ────────────────────────────────────
create table if not exists public.measurements (
  id           uuid primary key default uuid_generate_v4(),
  operation_id uuid references public.operations(id),
  kind         text not null check (kind in (
                 'SA','rugosite','bresle','temp_air','temp_support',
                 'HR','point_rosee','WFT','DFT'
               )),
  value        numeric not null,
  unit         text not null,
  photo_url    text,
  at           timestamptz default now(),
  by           uuid references public.users(id)
);

-- ── Rapports ─────────────────────────────────────────────────────────────
create table if not exists public.reports (
  id           uuid primary key default uuid_generate_v4(),
  worksite_id  uuid not null references public.worksites(id),
  kind         text not null check (kind in ('avancement','fin')),
  date         date not null,
  content      jsonb not null default '{}',
  validated_by uuid references public.users(id),
  validated_at timestamptz,
  locked       boolean not null default false
);

-- ── Journal immuable ─────────────────────────────────────────────────────
create table if not exists public.journal (
  id         uuid primary key default uuid_generate_v4(),
  type       text not null,
  author     uuid references public.users(id),
  role       text not null,
  at         timestamptz default now(),
  action     text not null,
  detail     jsonb default '{}',
  conditions text,
  reason     text
);

create or replace rule journal_no_update as on update to public.journal do instead nothing;
create or replace rule journal_no_delete as on delete to public.journal do instead nothing;

-- ═══════════════════════════════════════════════════════════════════════════
-- SECTION 2 — MODULE INSTALLATION & MATÉRIEL
-- ═══════════════════════════════════════════════════════════════════════════

-- ── Catalogue équipements ─────────────────────────────────────────────────
create table if not exists public.equipements (
  id                  uuid primary key default gen_random_uuid(),
  type                text not null check (type in (
                        'conteneur','compresseur','tremie','sableuse','depoussiéreur'
                      )),
  nom                 text not null,
  marque              text,
  modele              text,
  -- Compresseur
  capacite_gnr        numeric,
  conso_ralenti       numeric,
  conso_1_sableuse    numeric,
  conso_2_sableuses   numeric,
  conso_3_sableuses   numeric,
  conso_4_sableuses   numeric,
  -- Trémie
  capacite_tremie     numeric,
  abrasif_type        text,
  -- Sableuse
  debit_abrasif_kg_h  numeric,
  -- Dépoussiéreur
  volume_seau         numeric,
  -- Alertes
  seuil_alerte_pct    numeric default 25,
  -- ESP32 (futur)
  esp32_id            text,
  gpio_pin            integer,
  created_at          timestamptz default now() not null
);

-- ── Installations (chaîne de sablage sur un chantier) ────────────────────
create table if not exists public.installations (
  id          uuid primary key default gen_random_uuid(),
  chantier_id uuid references public.worksites(id) on delete cascade not null,
  nom         text not null,
  date_debut  date,
  date_fin    date,
  statut      text not null default 'actif'
                check (statut in ('actif','pause','termine')),
  created_at  timestamptz default now() not null
);

-- ── Équipements d'une installation ───────────────────────────────────────
create table if not exists public.installation_equipements (
  id                    uuid primary key default gen_random_uuid(),
  installation_id       uuid references public.installations(id) on delete cascade not null,
  equipement_id         uuid references public.equipements(id) not null,

  -- Liens hiérarchiques (pointent vers d'autres installation_equipements)
  compresseur_ie_id     uuid references public.installation_equipements(id) on delete set null,
  tremie_ie_id          uuid references public.installation_equipements(id) on delete set null,

  -- Niveaux de départ (saisis à la création)
  niveau_gnr_depart         numeric,
  quantite_abrasif_depart   numeric,

  heure_chargement      timestamptz,
  created_at            timestamptz default now() not null
);

-- ── Sessions sableuse (chaque ON/OFF) ────────────────────────────────────
create table if not exists public.sessions_sableuse (
  id                          uuid primary key default gen_random_uuid(),
  installation_equipement_id  uuid references public.installation_equipements(id) on delete cascade not null,
  debut               timestamptz not null,
  fin                 timestamptz,
  duree_secondes      integer,
  source              text not null default 'manuel'
                        check (source in ('esp32','manuel')),
  micro_coupures      integer default 0,
  created_at          timestamptz default now() not null
);

-- ── Alertes installation ─────────────────────────────────────────────────
create table if not exists public.alertes (
  id              uuid primary key default gen_random_uuid(),
  installation_id uuid references public.installations(id) on delete cascade not null,
  equipement_id   uuid references public.equipements(id),
  type            text not null,
  message         text not null,
  niveau          text not null default 'warning'
                    check (niveau in ('info','warning','danger')),
  acquittee       boolean not null default false,
  created_at      timestamptz default now() not null
);

-- ── Recharges abrasif ────────────────────────────────────────────────────
create table if not exists public.recharges_abrasif (
  id                          uuid primary key default gen_random_uuid(),
  installation_id             uuid references public.installations(id) on delete cascade not null,
  installation_equipement_id  uuid references public.installation_equipements(id) on delete cascade not null,
  kg_ajoutes    numeric not null check (kg_ajoutes > 0),
  note          text,
  created_by    uuid references public.users(id),
  created_at    timestamptz default now() not null
);

-- ── Pleins GNR ───────────────────────────────────────────────────────────
create table if not exists public.pleins_gnr (
  id                          uuid primary key default gen_random_uuid(),
  installation_id             uuid references public.installations(id) on delete cascade not null,
  installation_equipement_id  uuid references public.installation_equipements(id) on delete cascade not null,
  litres_ajoutes  numeric not null check (litres_ajoutes > 0),
  note            text,
  created_by      uuid references public.users(id),
  created_at      timestamptz default now() not null
);

-- ── Anomalies matériel ───────────────────────────────────────────────────
create table if not exists public.anomalies_materiel (
  id                          uuid primary key default gen_random_uuid(),
  installation_id             uuid references public.installations(id) on delete cascade not null,
  installation_equipement_id  uuid references public.installation_equipements(id) on delete set null,
  type          text not null default 'autre',
  description   text,
  severite      text not null default 'moyenne'
                  check (severite in ('faible','moyenne','critique')),
  statut        text not null default 'ouverte'
                  check (statut in ('ouverte','traitee')),
  created_by    uuid references public.users(id),
  created_at    timestamptz default now() not null,
  resolved_at   timestamptz,
  resolved_by   uuid references public.users(id)
);

-- ── Journées installation (historique quotidien) ──────────────────────────
create table if not exists public.journees_installation (
  id               uuid primary key default gen_random_uuid(),
  installation_id  uuid references public.installations(id) on delete cascade not null,
  date             date not null,
  heure_debut      timestamptz,
  heure_fin        timestamptz,
  abrasif_kg_debut numeric,
  abrasif_kg_fin   numeric,
  gnr_l_debut      numeric,
  gnr_l_fin        numeric,
  notes            text,
  cloture_par      uuid references public.users(id),
  created_at       timestamptz default now()
);

-- ═══════════════════════════════════════════════════════════════════════════
-- SECTION 3 — ROW LEVEL SECURITY
-- Toutes les politiques sont supprimées puis recréées → relançable sans erreur
-- ═══════════════════════════════════════════════════════════════════════════

-- Activation RLS sur toutes les tables
alter table public.agences                  enable row level security;
alter table public.users                    enable row level security;
alter table public.worksite_types           enable row level security;
alter table public.worksites                enable row level security;
alter table public.conteneurs               enable row level security;
alter table public.conteneur_items          enable row level security;
alter table public.zones                    enable row level security;
alter table public.operations               enable row level security;
alter table public.timeentries              enable row level security;
alter table public.blocages                 enable row level security;
alter table public.checklist_templates      enable row level security;
alter table public.checklist_instances      enable row level security;
alter table public.photos                   enable row level security;
alter table public.consumables_planned      enable row level security;
alter table public.consumables_variances    enable row level security;
alter table public.consumables_reappros     enable row level security;
alter table public.reserves                 enable row level security;
alter table public.requests                 enable row level security;
alter table public.measurements             enable row level security;
alter table public.reports                  enable row level security;
alter table public.journal                  enable row level security;
alter table public.equipements              enable row level security;
alter table public.installations            enable row level security;
alter table public.installation_equipements enable row level security;
alter table public.sessions_sableuse        enable row level security;
alter table public.alertes                  enable row level security;
alter table public.recharges_abrasif        enable row level security;
alter table public.pleins_gnr               enable row level security;
alter table public.anomalies_materiel       enable row level security;
alter table public.journees_installation    enable row level security;

-- Suppression de TOUTES les politiques existantes (DROP IF EXISTS = jamais d'erreur)
do $$
declare
  r record;
begin
  for r in (
    select policyname, tablename
    from pg_policies
    where schemaname = 'public'
  ) loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- Recréation des politiques — politique universelle : utilisateur authentifié = accès total
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'agences', 'users', 'worksite_types', 'worksites',
    'conteneurs', 'conteneur_items', 'zones', 'operations',
    'timeentries', 'blocages', 'checklist_templates', 'checklist_instances',
    'photos', 'consumables_planned', 'consumables_variances', 'consumables_reappros',
    'reserves', 'requests', 'measurements', 'reports', 'journal',
    'equipements', 'installations', 'installation_equipements',
    'sessions_sableuse', 'alertes', 'recharges_abrasif', 'pleins_gnr',
    'anomalies_materiel', 'journees_installation'
  ] loop
    execute format(
      'create policy "acces_authentifie" on public.%I
       for all using (auth.role() = ''authenticated'')
       with check (auth.role() = ''authenticated'')',
      tbl
    );
  end loop;
end $$;

-- ── Storage — bucket "photos" ─────────────────────────────────────────────
drop policy if exists "Authenticated upload photos" on storage.objects;
drop policy if exists "Public read photos"          on storage.objects;

create policy "Authenticated upload photos"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'photos');

create policy "Public read photos"
  on storage.objects for select
  using (bucket_id = 'photos');

-- ═══════════════════════════════════════════════════════════════════════════
-- SECTION 4 — DONNÉES CATALOGUE ÉQUIPEMENTS YDEM
-- (Référentiel des machines — pas des données de démo chantier)
-- ═══════════════════════════════════════════════════════════════════════════

insert into public.equipements (type, nom, marque, modele,
  capacite_gnr, conso_ralenti, conso_1_sableuse, conso_2_sableuses,
  conso_3_sableuses, conso_4_sableuses)
values
  ('compresseur', 'Compresseur 12/235', 'Atlas Copco', 'XATS 12/235', 300, 8, 18, 28, 36, 44),
  ('compresseur', 'Compresseur Compair', 'CompAir', 'C76',            250, 6, 15, 24, 32, 40),
  ('compresseur', 'Compresseur 10/105', 'Atlas Copco', 'XAS 10/105',  200, 5, 12, 20, 28, 36)
on conflict do nothing;

insert into public.equipements (type, nom, marque, modele, capacite_tremie, abrasif_type, seuil_alerte_pct)
values
  ('tremie', 'Trémie inox 1', 'YDEM', 'IBC 1000L', 2500, 'Garnet', 25),
  ('tremie', 'Trémie inox 2', 'YDEM', 'IBC 1000L', 2500, 'Garnet', 25)
on conflict do nothing;

insert into public.equipements (type, nom, marque, modele, debit_abrasif_kg_h)
values
  ('sableuse', 'Sableuse Clemco 1', 'Clemco', '200L', 180),
  ('sableuse', 'Sableuse Clemco 2', 'Clemco', '200L', 180),
  ('sableuse', 'Sableuse Clemco 3', 'Clemco', '200L', 180),
  ('sableuse', 'Sableuse Clemco 4', 'Clemco', '200L', 180)
on conflict do nothing;

insert into public.equipements (type, nom, marque, modele, volume_seau)
values
  ('depoussiéreur', 'Dépoussiéreur 22 KW', 'Donaldson', 'DF-T 22', 150)
on conflict do nothing;
