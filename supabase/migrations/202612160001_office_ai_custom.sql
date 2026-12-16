-- Office AI: a "custom" API format (called OpenAI-compatible) with an admin-given name.
-- Run after 202612150004_office_ai.sql.

alter table public.office_ai_settings add column if not exists name text not null default '' check (length(name) <= 100);

alter table public.office_ai_settings drop constraint if exists office_ai_settings_provider_check;
alter table public.office_ai_settings add constraint office_ai_settings_provider_check
  check (provider in ('openai', 'gemini', 'anthropic', 'custom'));
