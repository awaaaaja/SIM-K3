begin;

create table if not exists public.sim_k3_personnel (
  id uuid primary key,
  registration text not null,
  record jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists sim_k3_personnel_registration_key
  on public.sim_k3_personnel (lower(registration));

create table if not exists public.sim_k3_settings (
  id integer primary key check (id = 1),
  record jsonb not null
);

alter table public.sim_k3_personnel enable row level security;
alter table public.sim_k3_settings enable row level security;
revoke all on public.sim_k3_personnel from public, anon, authenticated;
revoke all on public.sim_k3_settings from public, anon, authenticated;
grant select, insert, update, delete on public.sim_k3_personnel to service_role;
grant select, insert, update, delete on public.sim_k3_settings to service_role;

commit;
