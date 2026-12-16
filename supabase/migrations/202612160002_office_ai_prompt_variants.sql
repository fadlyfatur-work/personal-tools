-- Office AI: several named prompts per AI feature; the admin marks at most one active per feature.
-- With no active prompt the built-in prompt from the code is used. Run after 202612150004_office_ai.sql.
-- office_ai_prompts (one override per feature) is copied here and left in place, unused.

create table if not exists public.office_ai_prompt_variants (
  id uuid primary key default gen_random_uuid(),
  feature text not null check (feature ~ '^[a-z_]{1,50}$'),
  name text not null check (length(btrim(name)) between 1 and 80),
  prompt text not null check (length(prompt) between 1 and 8000),
  active boolean not null default false,
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists office_ai_prompt_variants_one_active on public.office_ai_prompt_variants (feature) where active;

insert into public.office_ai_prompt_variants (feature, name, prompt, active, updated_by, updated_at)
select p.feature, 'Prompt kustom', p.prompt, true, p.updated_by, p.updated_at
from public.office_ai_prompts p
where not exists (select 1 from public.office_ai_prompt_variants v where v.feature = p.feature);

alter table public.office_ai_prompt_variants enable row level security;
revoke all on public.office_ai_prompt_variants from anon, authenticated;
grant all on public.office_ai_prompt_variants to service_role;

notify pgrst, 'reload schema';
