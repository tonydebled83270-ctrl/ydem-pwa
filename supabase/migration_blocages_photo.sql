-- Ajoute la colonne photo_url à la table blocages
-- À lancer dans Supabase SQL Editor → Run (après migration_blocages.sql)

alter table public.blocages add column if not exists photo_url text;
