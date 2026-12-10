-- MPTK pages were slow because ahsp_mptk_validation re-validated every component on every request.
-- This stores the validation result per component; a trigger on ahsp_items keeps it current.
-- The two MPTK views keep their columns, so the RPC functions and the app do not change.
--
-- If a later migration changes ahsp_validate_mptk_component, ahsp_name_key, or ahsp_unit_key,
-- it must end with: select public.ahsp_mptk_cache_rebuild();
--
-- Rollback: run the two "create or replace view public.ahsp_mptk_*" statements from
-- 202611210002_ahsp_item_archiving.sql again, then:
--   drop trigger ahsp_mptk_cache_sync on public.ahsp_items;
--   drop function public.ahsp_mptk_cache_sync(), public.ahsp_mptk_cache_rebuild(), public.ahsp_mptk_cache_item(uuid, jsonb, text);
--   drop table public.ahsp_mptk_cache;
begin;

-- No item may change between the backfill and the moment the trigger takes over.
lock table public.ahsp_items in share row exclusive mode;

create table if not exists public.ahsp_mptk_cache (
  item_id uuid not null references public.ahsp_items(id) on delete cascade,
  position bigint not null,
  component jsonb not null,
  component_key text not null,
  usable boolean not null,
  primary key (item_id, position)
);
create index if not exists ahsp_mptk_cache_key on public.ahsp_mptk_cache (component_key) where usable;
alter table public.ahsp_mptk_cache enable row level security;
revoke all on public.ahsp_mptk_cache from public, anon, authenticated;
grant select, insert, update, delete on public.ahsp_mptk_cache to service_role;

create or replace function public.ahsp_mptk_cache_item(p_item_id uuid, p_components jsonb, p_origin text)
returns void language sql security invoker set search_path = public as $$
  delete from ahsp_mptk_cache where item_id = p_item_id;
  insert into ahsp_mptk_cache (item_id, position, component, component_key, usable)
  select p_item_id, c.ordinality, validated.component,
    md5(jsonb_build_array(validated.component->>'group', ahsp_name_key(validated.component->>'name'),
      ahsp_unit_key(validated.component->>'unit'))::text),
    validated.component->'validation_issues' = '[]'::jsonb
      and ahsp_name_key(validated.component->>'name') <> ''
      and ahsp_unit_key(validated.component->>'unit') <> ''
  from jsonb_array_elements(p_components) with ordinality c(value, ordinality)
  cross join lateral (
    select ahsp_validate_mptk_component(c.value - 'variables', p_origin) as component
    offset 0
  ) validated
  where c.value->>'group' in ('tenaga','bahan','alat');
$$;

create or replace function public.ahsp_mptk_cache_sync()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  perform ahsp_mptk_cache_item(new.id, new.components, new.analysis_origin);
  return null;
end;
$$;

create or replace function public.ahsp_mptk_cache_rebuild()
returns bigint language plpgsql security invoker set search_path = public as $$
begin
  perform ahsp_mptk_cache_item(id, components, analysis_origin) from ahsp_items;
  return (select count(*) from ahsp_mptk_cache);
end;
$$;

revoke all on function public.ahsp_mptk_cache_item(uuid, jsonb, text), public.ahsp_mptk_cache_sync(), public.ahsp_mptk_cache_rebuild() from public, anon, authenticated;
grant execute on function public.ahsp_mptk_cache_item(uuid, jsonb, text), public.ahsp_mptk_cache_sync(), public.ahsp_mptk_cache_rebuild() to service_role;

drop trigger if exists ahsp_mptk_cache_sync on public.ahsp_items;
create trigger ahsp_mptk_cache_sync
  after insert or update of components, analysis_origin on public.ahsp_items
  for each row execute function public.ahsp_mptk_cache_sync();

select public.ahsp_mptk_cache_rebuild() as komponen_tersimpan;

-- Same columns, same order as 202611210002.
create or replace view public.ahsp_mptk_validation with (security_invoker = true) as
  select i.id as item_id, c.position, i.field, i.regulation, c.component
  from public.ahsp_mptk_cache c
  join public.ahsp_items i on i.id = c.item_id
  where i.regulation in ('SE 47/2026','PERMEN 08/2023','SE 182/2025','SPTJM')
    and i.archived_at is null;
revoke all on public.ahsp_mptk_validation from public, anon, authenticated;
grant select on public.ahsp_mptk_validation to service_role;

create or replace view public.ahsp_mptk_occurrences with (security_invoker = true) as
  select c.component_key,
    c.component->>'group' as component_group, c.component->>'name' as name,
    coalesce(c.component->>'code','') as code, c.component->>'unit' as unit,
    c.component->'coefficient' as coefficient, coalesce(c.component->>'expression','') as expression,
    c.position, i.id as item_id, i.code as item_code, i.name as item_name,
    i.unit as item_unit, i.output_quantity, i.field, i.division, i.regulation,
    i.analysis_status, i.source_id, i.page_from, i.page_to,
    c.component->>'original_group' as original_group,
    c.component->>'original_name' as original_name,
    (c.component->>'category_corrected')::boolean as category_corrected
  from public.ahsp_mptk_cache c
  join public.ahsp_items i on i.id = c.item_id
  where c.usable
    and i.regulation in ('SE 47/2026','PERMEN 08/2023','SE 182/2025','SPTJM')
    and i.archived_at is null
    and c.component->>'group' in ('tenaga','bahan','alat');
revoke all on public.ahsp_mptk_occurrences from public, anon, authenticated;
grant select on public.ahsp_mptk_occurrences to service_role;

analyze public.ahsp_mptk_cache;
notify pgrst, 'reload schema';
commit;
