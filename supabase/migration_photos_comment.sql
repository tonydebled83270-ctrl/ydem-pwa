-- MODIFICATION 5 — ajout colonne commentaire sur les photos
-- À coller dans Supabase SQL Editor → Run

alter table public.photos add column if not exists comment text;
