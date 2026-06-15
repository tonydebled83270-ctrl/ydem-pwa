-- PHASE 2 — Pointage & heures
-- À coller dans Supabase SQL Editor → Run

-- 1. Trigger : protège server_timestamp après l'INSERT (non modifiable)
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

-- 2. S'assurer que server_timestamp a bien un DEFAULT now() et est NOT NULL
alter table public.timeentries
  alter column server_timestamp set default now(),
  alter column server_timestamp set not null;

-- 3. Remplir les lignes existantes qui auraient server_timestamp null
update public.timeentries
set server_timestamp = created_at
where server_timestamp is null
  and created_at is not null;

-- Au cas où created_at n'existe pas, fallback sur now()
update public.timeentries
set server_timestamp = now()
where server_timestamp is null;
