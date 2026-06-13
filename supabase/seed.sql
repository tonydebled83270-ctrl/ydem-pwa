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

-- ─── 5. Modèles de checklists ────────────────────────────────────────
-- ⚠️ À adapter selon les procédures terrain avant la mise en production

-- Début de journée — standard
insert into public.checklist_templates (id, scope, operation_type, items)
values (
  'cccccccc-0000-0000-0000-000000000001', 'debut_journee', null,
  '[
    {"id":"epi_porte",        "label":"EPI portés : casque, gants, chaussures de sécurité, combinaison","bloquant":true},
    {"id":"zone_securisee",   "label":"Zone de travail sécurisée et balisée","bloquant":true},
    {"id":"conditions_meteo", "label":"Conditions météo vérifiées (humidité < 85 %, température > 5 °C)","bloquant":true},
    {"id":"chef_present",     "label":"Chef d''équipe présent sur site","bloquant":true},
    {"id":"compresseur",      "label":"Compresseur vérifié (pression, huile, niveau d''eau)","bloquant":false},
    {"id":"outillage_ok",     "label":"Outillage contrôlé et en bon état","bloquant":false}
  ]'::jsonb
) on conflict do nothing;

-- Début de journée — espace confiné
insert into public.checklist_templates (id, scope, operation_type, items)
values (
  'cccccccc-0000-0000-0000-000000000002', 'debut_journee_confine', null,
  '[
    {"id":"epi_porte",          "label":"EPI portés : casque, gants, chaussures de sécurité, combinaison","bloquant":true},
    {"id":"zone_securisee",     "label":"Zone de travail sécurisée et balisée","bloquant":true},
    {"id":"conditions_meteo",   "label":"Conditions météo vérifiées (humidité < 85 %, température > 5 °C)","bloquant":true},
    {"id":"chef_present",       "label":"Chef d''équipe présent sur site","bloquant":true},
    {"id":"compresseur",        "label":"Compresseur vérifié (pression, huile, niveau d''eau)","bloquant":false},
    {"id":"outillage_ok",       "label":"Outillage contrôlé et en bon état","bloquant":false},
    {"id":"permis_penetration", "label":"Permis de pénétration en espace confiné signé","bloquant":true},
    {"id":"controle_atmo",      "label":"Contrôle atmosphérique effectué (O2, CO, gaz)","bloquant":true},
    {"id":"ventilation_active", "label":"Système de ventilation en place et fonctionnel","bloquant":true},
    {"id":"surveillant_poste",  "label":"Surveillant posté à l''extérieur en permanence","bloquant":true},
    {"id":"secours_disponible", "label":"Équipement de secours disponible (DRAGER, treuil)","bloquant":true}
  ]'::jsonb
) on conflict do nothing;

-- Fin — Installation
insert into public.checklist_templates (id, scope, operation_type, items)
values (
  'cccccccc-0000-0000-0000-000000000003', 'operation', 'installation',
  '[
    {"id":"zone_preparee",         "label":"Zone préparée et accessible","bloquant":false},
    {"id":"protection_positionnee","label":"Matériel de protection positionné","bloquant":false},
    {"id":"zones_sensibles",       "label":"Zones sensibles identifiées et protégées","bloquant":false},
    {"id":"controle_visuel",       "label":"Contrôle visuel de l''ensemble effectué","bloquant":false}
  ]'::jsonb
) on conflict do nothing;

-- Fin — Protection / Masquage
insert into public.checklist_templates (id, scope, operation_type, items)
values (
  'cccccccc-0000-0000-0000-000000000004', 'operation', 'protection',
  '[
    {"id":"zones_non_traitees","label":"Toutes les zones non traitées sont protégées","bloquant":true},
    {"id":"masques_fixes",     "label":"Masques et protections fixés solidement","bloquant":true},
    {"id":"joints_ok",         "label":"Joints d''étanchéité vérifiés","bloquant":false},
    {"id":"controle_visuel",   "label":"Contrôle visuel de l''ensemble effectué","bloquant":false}
  ]'::jsonb
) on conflict do nothing;

-- Fin — Sablage
insert into public.checklist_templates (id, scope, operation_type, items)
values (
  'cccccccc-0000-0000-0000-000000000005', 'operation', 'sablage',
  '[
    {"id":"surface_propre",      "label":"Surface propre, sèche et sans contamination","bloquant":true},
    {"id":"rugosite_conforme",   "label":"Profil de rugosité conforme (mesuré et noté)","bloquant":true},
    {"id":"couverture_complete", "label":"Couverture complète de la surface","bloquant":true},
    {"id":"photos_surface",      "label":"Photo surface sablée prise","bloquant":true},
    {"id":"photos_rugosite",     "label":"Photo mesure rugosité prise","bloquant":true},
    {"id":"protections_ok",      "label":"Protections en place sur zones masquées","bloquant":false}
  ]'::jsonb
) on conflict do nothing;

-- Fin — Rinçage / Re-sablage
insert into public.checklist_templates (id, scope, operation_type, items)
values (
  'cccccccc-0000-0000-0000-000000000006', 'operation', 'rincage',
  '[
    {"id":"surface_propre","label":"Surface propre après rinçage","bloquant":true},
    {"id":"inspection_ok", "label":"Inspection visuelle complète effectuée","bloquant":true},
    {"id":"pret_peinture", "label":"Surface prête pour la peinture","bloquant":true},
    {"id":"delai_ok",      "label":"Délai entre sablage et peinture respecté","bloquant":false}
  ]'::jsonb
) on conflict do nothing;

-- Fin — Peinture
insert into public.checklist_templates (id, scope, operation_type, items)
values (
  'cccccccc-0000-0000-0000-000000000007', 'operation', 'peinture',
  '[
    {"id":"couverture_complete","label":"Toutes les zones sont peintes","bloquant":true},
    {"id":"wft_conforme",       "label":"Épaisseur humide (WFT) conforme et mesurée","bloquant":true},
    {"id":"photo_wft",          "label":"Photo jauge WFT prise","bloquant":true},
    {"id":"photo_zone",         "label":"Photo zone peinte prise","bloquant":true},
    {"id":"delai_recouvrement", "label":"Délai de recouvrement respecté","bloquant":false},
    {"id":"pas_de_defauts",     "label":"Aucun défaut visible (coulures, manques)","bloquant":false}
  ]'::jsonb
) on conflict do nothing;

-- Fin — Repli / Contrôle final
insert into public.checklist_templates (id, scope, operation_type, items)
values (
  'cccccccc-0000-0000-0000-000000000008', 'operation', 'repli',
  '[
    {"id":"dft_conforme",        "label":"Mesures DFT conformes au cahier des charges","bloquant":true},
    {"id":"photo_dft",           "label":"Photo mesure DFT prise","bloquant":true},
    {"id":"photo_zone",          "label":"Photo zone livrée prise","bloquant":true},
    {"id":"zone_nettoyee",       "label":"Zone nettoyée","bloquant":false},
    {"id":"materiel_repli",      "label":"Tout le matériel replié","bloquant":false},
    {"id":"reserves_documentees","label":"Réserves éventuelles documentées","bloquant":false}
  ]'::jsonb
) on conflict do nothing;

-- ─── 6. Note bucket Supabase Storage ─────────────────────────────────
-- Pour les photos obligatoires, crée un bucket MANUELLEMENT :
-- Supabase Dashboard → Storage → New bucket → Nom : "photos" → Public : oui → Create
