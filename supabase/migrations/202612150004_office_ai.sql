-- Office AI: one admin-managed connection plus editable prompts per AI feature.
-- The API key is stored encrypted (AES-256-GCM, key derived from a server secret); only service_role can read these tables.

create table if not exists public.office_ai_settings (
  id smallint primary key default 1 check (id = 1),
  provider text not null check (provider in ('openai', 'gemini', 'anthropic')),
  endpoint text not null check (endpoint ~ '^https://' and length(endpoint) <= 500),
  model text not null check (length(model) between 1 and 200),
  key_ciphertext text not null check (length(key_ciphertext) <= 4000),
  updated_by text,
  updated_at timestamptz not null default now()
);

create table if not exists public.office_ai_prompts (
  feature text primary key check (feature ~ '^[a-z_]{1,50}$'),
  prompt text not null check (length(prompt) between 1 and 8000),
  updated_by text,
  updated_at timestamptz not null default now()
);

alter table public.office_ai_settings enable row level security;
alter table public.office_ai_prompts enable row level security;
revoke all on public.office_ai_settings, public.office_ai_prompts from anon, authenticated;
grant all on public.office_ai_settings, public.office_ai_prompts to service_role;

notify pgrst, 'reload schema';
