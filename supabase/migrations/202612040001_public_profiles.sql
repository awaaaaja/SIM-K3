begin;

create table if not exists public.sim_k3_profiles (
  id uuid primary key,
  profile jsonb not null,
  uploaded_files jsonb not null default '[]'::jsonb,
  photo jsonb,
  theme jsonb not null default '{}'::jsonb,
  published_at timestamptz not null default now()
);

alter table public.sim_k3_profiles enable row level security;
revoke all on public.sim_k3_profiles from public, anon, authenticated;
grant select, insert, update, delete on public.sim_k3_profiles to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sim-k3-documents', 'sim-k3-documents', false, 20971520,
        array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

commit;
