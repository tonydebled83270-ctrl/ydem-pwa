-- ═══════════════════════════════════════════════════════════════════════
-- YDEM — Module Installation & Suivi Matériel
-- À coller dans l'éditeur SQL de Supabase et exécuter UNE seule fois.
-- Les tables créées ici sont toutes en "create if not exists" :
-- vous pouvez relancer sans risque si certaines existent déjà.
-- ═══════════════════════════════════════════════════════════════════════

-- ───────────────────────────────────────────────────────────────────────
-- 1. CATALOGUE ÉQUIPEMENTS
--    Référentiel des machines YDEM (compresseur, trémie, sableuse, etc.)
-- ───────────────────────────────────────────────────────────────────────
create table if not exists public.equipements (
  id                  uuid primary key default gen_random_uuid(),

  -- Identification
  type                text not null check (type in (
                        'conteneur', 'compresseur', 'tremie',
                        'sableuse', 'depoussiéreur'
                      )),
  nom                 text not null,
  marque              text,
  modele              text,

  -- Compresseur : carburant et consommation GNR (L/h)
  capacite_gnr        numeric,           -- litres (réservoir max)
  conso_ralenti       numeric,           -- L/h au ralenti (0 sableuse)
  conso_1_sableuse    numeric,           -- L/h avec 1 sableuse active
  conso_2_sableuses   numeric,           -- L/h avec 2 sableuses actives
  conso_3_sableuses   numeric,           -- L/h avec 3 sableuses actives
  conso_4_sableuses   numeric,           -- L/h avec 4 sableuses actives

  -- Trémie : capacité en kg
  capacite_tremie     numeric,           -- kg (volume total)
  abrasif_type        text,              -- 'Garnet', 'Corindon', etc.

  -- Sableuse : débit abrasif
  debit_abrasif_kg_h  numeric,           -- kg/h consommé quand active

  -- Dépoussiéreur : seau de récupération
  volume_seau         numeric,           -- kg max dans le seau

  -- Alertes automatiques
  seuil_alerte_pct    numeric default 25, -- % sous lequel une alerte se déclenche

  -- ESP32 (futur)
  esp32_id            text,
  gpio_pin            integer,

  created_at          timestamptz default now() not null
);

-- ───────────────────────────────────────────────────────────────────────
-- 2. INSTALLATIONS
--    Une installation = une chaîne de sablage active sur un chantier.
--    Un chantier peut avoir plusieurs installations (successives).
-- ───────────────────────────────────────────────────────────────────────
create table if not exists public.installations (
  id          uuid primary key default gen_random_uuid(),
  chantier_id uuid references public.worksites(id) on delete cascade not null,
  nom         text not null,
  date_debut  date,
  date_fin    date,
  statut      text not null default 'actif'
                check (statut in ('actif', 'pause', 'termine')),
  created_at  timestamptz default now() not null
);

-- ───────────────────────────────────────────────────────────────────────
-- 3. ÉQUIPEMENTS D'UNE INSTALLATION
--    Lie les machines du catalogue à une installation précise.
--    Stocke aussi les niveaux de départ (GNR, abrasif).
-- ───────────────────────────────────────────────────────────────────────
create table if not exists public.installation_equipements (
  id                    uuid primary key default gen_random_uuid(),
  installation_id       uuid references public.installations(id) on delete cascade not null,
  equipement_id         uuid references public.equipements(id) not null,

  -- Lien hiérarchique : une sableuse est rattachée à un compresseur
  equipement_parent_id  uuid references public.equipements(id),

  -- Niveaux de départ (saisis lors de la création de l'installation)
  niveau_gnr_depart         numeric,  -- litres (pour compresseur)
  quantite_abrasif_depart   numeric,  -- kg (pour trémie)

  heure_chargement      timestamptz,  -- quand l'installation a démarré
  created_at            timestamptz default now() not null
);

-- ───────────────────────────────────────────────────────────────────────
-- 4. SESSIONS SABLEUSE
--    Chaque ON/OFF d'une sableuse = une ligne.
--    Sert à calculer heures de fonctionnement, abrasif consommé, GNR.
-- ───────────────────────────────────────────────────────────────────────
create table if not exists public.sessions_sableuse (
  id                          uuid primary key default gen_random_uuid(),
  installation_equipement_id  uuid references public.installation_equipements(id) on delete cascade not null,

  debut               timestamptz not null,
  fin                 timestamptz,           -- null = session en cours
  duree_secondes      integer,               -- calculé à l'arrêt

  source              text not null default 'manuel'
                        check (source in ('esp32', 'manuel')),
  micro_coupures      integer default 0,     -- détectées par l'ESP32

  created_at          timestamptz default now() not null
);

-- ───────────────────────────────────────────────────────────────────────
-- 5. ALERTES
--    Alertes générées automatiquement (niveau bas, anomalie, etc.)
-- ───────────────────────────────────────────────────────────────────────
create table if not exists public.alertes (
  id              uuid primary key default gen_random_uuid(),
  installation_id uuid references public.installations(id) on delete cascade not null,
  equipement_id   uuid references public.equipements(id),

  type            text not null,   -- 'niveau_bas', 'gnr_bas', 'seau_plein', etc.
  message         text not null,
  niveau          text not null default 'warning'
                    check (niveau in ('info', 'warning', 'danger')),
  acquittee       boolean not null default false,

  created_at      timestamptz default now() not null
);

-- ───────────────────────────────────────────────────────────────────────
-- 6. RECHARGES ABRASIF
--    Quand on remet de l'abrasif dans une trémie en cours de chantier.
--    Remonte le niveau calculé automatiquement.
-- ───────────────────────────────────────────────────────────────────────
create table if not exists public.recharges_abrasif (
  id                          uuid primary key default gen_random_uuid(),
  installation_id             uuid references public.installations(id) on delete cascade not null,
  installation_equipement_id  uuid references public.installation_equipements(id) on delete cascade not null,

  kg_ajoutes    numeric not null check (kg_ajoutes > 0),
  note          text,
  created_by    uuid references public.users(id),
  created_at    timestamptz default now() not null
);

-- ───────────────────────────────────────────────────────────────────────
-- 7. PLEINS GNR
--    Quand on fait le plein de carburant du compresseur.
--    Remonte l'autonomie calculée automatiquement.
-- ───────────────────────────────────────────────────────────────────────
create table if not exists public.pleins_gnr (
  id                          uuid primary key default gen_random_uuid(),
  installation_id             uuid references public.installations(id) on delete cascade not null,
  installation_equipement_id  uuid references public.installation_equipements(id) on delete cascade not null,

  litres_ajoutes  numeric not null check (litres_ajoutes > 0),
  note            text,
  created_by      uuid references public.users(id),
  created_at      timestamptz default now() not null
);

-- ───────────────────────────────────────────────────────────────────────
-- 8. ANOMALIES MATÉRIEL
--    Bouchage, fuite, pression trop faible, seau plein, etc.
--    Déclarées par le chef ou l'opérateur depuis l'app.
-- ───────────────────────────────────────────────────────────────────────
create table if not exists public.anomalies_materiel (
  id                          uuid primary key default gen_random_uuid(),
  installation_id             uuid references public.installations(id) on delete cascade not null,
  installation_equipement_id  uuid references public.installation_equipements(id) on delete set null,

  type          text not null default 'autre',
  -- valeurs : 'bouchage' | 'fuite' | 'pression_faible' | 'arret_inopiné' | 'seau_plein' | 'autre'

  description   text,
  severite      text not null default 'moyenne'
                  check (severite in ('faible', 'moyenne', 'critique')),
  statut        text not null default 'ouverte'
                  check (statut in ('ouverte', 'traitee')),

  created_by    uuid references public.users(id),
  created_at    timestamptz default now() not null,
  resolved_at   timestamptz,
  resolved_by   uuid references public.users(id)
);

-- ═══════════════════════════════════════════════════════════════════════
-- ACCÈS (Row Level Security)
-- Politique simple : tout utilisateur authentifié peut tout lire/écrire.
-- À affiner selon vos rôles si nécessaire.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.equipements              enable row level security;
alter table public.installations            enable row level security;
alter table public.installation_equipements enable row level security;
alter table public.sessions_sableuse        enable row level security;
alter table public.alertes                  enable row level security;
alter table public.recharges_abrasif        enable row level security;
alter table public.pleins_gnr              enable row level security;
alter table public.anomalies_materiel       enable row level security;

-- Politiques d'accès (utilisateurs connectés)
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'equipements', 'installations', 'installation_equipements',
    'sessions_sableuse', 'alertes',
    'recharges_abrasif', 'pleins_gnr', 'anomalies_materiel'
  ] loop
    execute format(
      'create policy if not exists "acces_authentifie" on public.%I
       for all using (auth.role() = ''authenticated'')
       with check (auth.role() = ''authenticated'')',
      tbl
    );
  end loop;
end $$;

-- ═══════════════════════════════════════════════════════════════════════
-- DONNÉES DE DÉMO — Catalogue équipements YDEM
-- (optionnel — supprimez cette section si vous avez déjà des données)
-- ═══════════════════════════════════════════════════════════════════════

insert into public.equipements (type, nom, marque, modele,
  capacite_gnr, conso_ralenti, conso_1_sableuse, conso_2_sableuses,
  conso_3_sableuses, conso_4_sableuses)
values
  ('compresseur', 'Compresseur 12/235', 'Atlas Copco', 'XATS 12/235',
   300, 8, 18, 28, 36, 44)
on conflict do nothing;

insert into public.equipements (type, nom, marque, modele,
  capacite_gnr, conso_ralenti, conso_1_sableuse, conso_2_sableuses,
  conso_3_sableuses, conso_4_sableuses)
values
  ('compresseur', 'Compresseur Compair', 'CompAir', 'C76',
   250, 6, 15, 24, 32, 40)
on conflict do nothing;

insert into public.equipements (type, nom, marque, modele,
  capacite_tremie, abrasif_type, seuil_alerte_pct)
values
  ('tremie', 'Trémie inox 1', 'YDEM', 'IBC 1000L', 2500, 'Garnet', 25)
on conflict do nothing;

insert into public.equipements (type, nom, marque, modele,
  capacite_tremie, abrasif_type, seuil_alerte_pct)
values
  ('tremie', 'Trémie inox 2', 'YDEM', 'IBC 1000L', 2500, 'Garnet', 25)
on conflict do nothing;

insert into public.equipements (type, nom, marque, modele,
  debit_abrasif_kg_h)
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
