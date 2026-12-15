-- Ruang berkas: admin membuat ruang + PIN dan mengunggah file; pengguna memilih ruang, memasukkan PIN, lalu mengunduh.
-- Terpisah dari generator surat (documents_*). Jalankan manual di Supabase SQL Editor.
begin;

create table if not exists public.file_rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 100),
  normalized_name text generated always as (lower(trim(name))) stored unique,
  description text not null default '' check (char_length(description) <= 500),
  pin_hash text,
  active boolean not null default true,
  revision integer not null default 1,
  access_version integer not null default 1,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.file_room_items (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.file_rooms(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  storage_key text unique,
  url text check (url is null or (char_length(url) <= 2000 and url ~* '^https?://')),
  size_bytes bigint not null default 0 check (size_bytes between 0 and 52428800),
  mime text not null default '',
  status text not null default 'pending' check (status in ('pending','ready')),
  check ((storage_key is null) <> (url is null)),
  uploaded_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists file_room_items_room on public.file_room_items(room_id, created_at desc);

-- Only the server (service role) reads or writes these tables.
alter table public.file_rooms enable row level security;
alter table public.file_room_items enable row level security;
revoke all on public.file_rooms, public.file_room_items from anon, authenticated;
grant all on public.file_rooms, public.file_room_items to service_role;

insert into storage.buckets(id, name, public, file_size_limit)
values ('files-private', 'files-private', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

notify pgrst, 'reload schema';
commit;
