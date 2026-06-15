-- MODIFICATION 2 : table blocages
-- À coller dans Supabase SQL Editor → Run

create table if not exists public.blocages (
  id           uuid primary key default uuid_generate_v4(),
  worksite_id  uuid not null references public.worksites(id) on delete cascade,
  type         text not null check (type in (
                 'acces_refuse','chaudronnerie','hygrometrie',
                 'ventilation','echafaudage','materiel','autre'
               )),
  description  text,
  photo_url    text,
  started_at   timestamptz not null default now(),
  resolved_at  timestamptz,
  reported_by  uuid references public.users(id),
  resolved_by  uuid references public.users(id),
  created_at   timestamptz not null default now()
);

alter table public.blocages enable row level security;

create policy "blocages_select" on public.blocages
  for select using (auth.role() = 'authenticated');

create policy "blocages_insert" on public.blocages
  for insert with check (auth.role() = 'authenticated');

create policy "blocages_update" on public.blocages
  for update using (auth.role() = 'authenticated');
