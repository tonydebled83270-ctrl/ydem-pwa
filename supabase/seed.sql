-- ============================================================
-- YDEM — Données de démonstration
-- ⚠️  À SUPPRIMER AVANT LA MISE EN PRODUCTION ⚠️
--
-- Ce script récupère automatiquement les UUID des utilisateurs
-- que tu as créés dans Authentication > Users.
-- Lance-le APRÈS avoir créé les 4 utilisateurs auth.
-- ============================================================

-- ─── 1. Profils utilisateurs (récupère les UUID automatiquement) ──
insert into public.users (id, email, name, initials, role, pin)
select
  au.id,
  au.email,
  case au.email
    when 'admin@ydem.fr'     then 'Admin Ydem'
    when 'chef@ydem.fr'      then 'Marc Dupont'
    when 'direction@ydem.fr' then 'Sophie Martin'
    when 'op1@ydem.fr'       then 'Jean Bertin'
    when 'op2@ydem.fr'       then 'Karim Ouali'
  end as name,
  case au.email
    when 'admin@ydem.fr'     then 'AY'
    when 'chef@ydem.fr'      then 'MD'
    when 'direction@ydem.fr' then 'SM'
    when 'op1@ydem.fr'       then 'JB'
    when 'op2@ydem.fr'       then 'KO'
  end as initials,
  case au.email
    when 'admin@ydem.fr'     then 'admin'
    when 'chef@ydem.fr'      then 'chef'
    when 'direction@ydem.fr' then 'gestion'
    when 'op1@ydem.fr'       then 'operator'
    when 'op2@ydem.fr'       then 'operator'
  end as role,
  case au.email
    when 'chef@ydem.fr'  then '1234'
    when 'admin@ydem.fr' then '0000'
    else null
  end as pin
from auth.users au
where au.email in ('admin@ydem.fr','chef@ydem.fr','direction@ydem.fr','op1@ydem.fr','op2@ydem.fr')
on conflict (email) do nothing;

-- ─── 2. Chantier de démonstration ───────────────────────────
insert into public.worksites (id, name, detail, client, location, paint_system, coats, status, created_by)
select
  'aaaaaaaa-0000-0000-0000-000000000001'::uuid,
  'Navire Mistral — Coque tribord',
  'Sablage Sa 2.5 + époxy 2 couches',
  'Armement Méditerranée',
  'Port de Marseille — Bassin J4',
  'Époxy zinc phosphate + époxy intermédiaire',
  2,
  'en_cours',
  u.id
from public.users u where u.email = 'admin@ydem.fr'
on conflict do nothing;

-- ─── 3. Les 6 opérations du chantier ────────────────────────
insert into public.operations (id, worksite_id, type, "order", status, planned_hours) values
  ('bbbbbbbb-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001','installation',1,'terminee', 8),
  ('bbbbbbbb-0000-0000-0000-000000000002','aaaaaaaa-0000-0000-0000-000000000001','protection',  2,'terminee', 6),
  ('bbbbbbbb-0000-0000-0000-000000000003','aaaaaaaa-0000-0000-0000-000000000001','sablage',     3,'en_cours',40),
  ('bbbbbbbb-0000-0000-0000-000000000004','aaaaaaaa-0000-0000-0000-000000000001','rincage',     4,'a_venir',  8),
  ('bbbbbbbb-0000-0000-0000-000000000005','aaaaaaaa-0000-0000-0000-000000000001','peinture',    5,'a_venir', 32),
  ('bbbbbbbb-0000-0000-0000-000000000006','aaaaaaaa-0000-0000-0000-000000000001','repli',       6,'a_venir',  8)
on conflict do nothing;

-- ─── 4. Consommables prévus ─────────────────────────────────
insert into public.consumables_planned (worksite_id, kind, label, qty_planned, unit) values
  ('aaaaaaaa-0000-0000-0000-000000000001','abrasif','Abrasif garnet G25',    2000,'kg'),
  ('aaaaaaaa-0000-0000-0000-000000000001','petit',  'Disques de meulage',      50,'u'),
  ('aaaaaaaa-0000-0000-0000-000000000001','petit',  'Buses de sablage',         4,'u'),
  ('aaaaaaaa-0000-0000-0000-000000000001','epi',    'Combinaisons jetables',   30,'u')
on conflict do nothing;
