-- ═══════════════════════════════════════════════════════════════
-- Migration : tables actions installation YDEM
-- À exécuter dans l'éditeur SQL de Supabase (une seule fois)
-- ═══════════════════════════════════════════════════════════════

-- 1. Recharges abrasif (quand on remet de l'abrasif dans une trémie)
create table if not exists recharges_abrasif (
  id                          uuid primary key default gen_random_uuid(),
  installation_id             uuid references installations(id) on delete cascade not null,
  installation_equipement_id  uuid references installation_equipements(id) on delete cascade not null,
  kg_ajoutes                  numeric not null check (kg_ajoutes > 0),
  note                        text,
  created_by                  uuid references users(id),
  created_at                  timestamptz default now() not null
);

-- 2. Pleins GNR (quand on fait le plein du compresseur)
create table if not exists pleins_gnr (
  id                          uuid primary key default gen_random_uuid(),
  installation_id             uuid references installations(id) on delete cascade not null,
  installation_equipement_id  uuid references installation_equipements(id) on delete cascade not null,
  litres_ajoutes              numeric not null check (litres_ajoutes > 0),
  note                        text,
  created_by                  uuid references users(id),
  created_at                  timestamptz default now() not null
);

-- 3. Anomalies matériel (bouchage, fuite, pression faible, etc.)
create table if not exists anomalies_materiel (
  id                          uuid primary key default gen_random_uuid(),
  installation_id             uuid references installations(id) on delete cascade not null,
  installation_equipement_id  uuid references installation_equipements(id) on delete set null,
  type                        text not null default 'autre',
  description                 text,
  severite                    text not null default 'moyenne' check (severite in ('faible', 'moyenne', 'critique')),
  statut                      text not null default 'ouverte' check (statut in ('ouverte', 'traitee')),
  created_by                  uuid references users(id),
  created_at                  timestamptz default now() not null,
  resolved_at                 timestamptz,
  resolved_by                 uuid references users(id)
);

-- Accès RLS (adapter selon votre politique Supabase)
alter table recharges_abrasif   enable row level security;
alter table pleins_gnr          enable row level security;
alter table anomalies_materiel  enable row level security;

-- Politique permissive pour les utilisateurs connectés
-- (à affiner selon vos rôles si nécessaire)
create policy "Accès utilisateurs connectés" on recharges_abrasif
  for all using (auth.role() = 'authenticated');

create policy "Accès utilisateurs connectés" on pleins_gnr
  for all using (auth.role() = 'authenticated');

create policy "Accès utilisateurs connectés" on anomalies_materiel
  for all using (auth.role() = 'authenticated');
