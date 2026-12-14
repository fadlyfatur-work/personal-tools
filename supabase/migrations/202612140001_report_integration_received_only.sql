-- Persentase integrasi pada riwayat rekap dihitung ulang: hanya paket yang
-- sudah diterima SIPD. integratedPackages/integrated (siap integrasi) tetap.
begin;

with province_counts as (
  select
    r.date,
    p.ordinality,
    p.value->>'id' as province_id,
    coalesce(metrics.total,0)::integer as total,
    coalesce(metrics.received,0)::integer as received
  from public.report_daily r
  cross join lateral jsonb_array_elements(r.document->'provinces') with ordinality as p(value,ordinality)
  left join lateral (
    select
      count(*)::integer as total,
      count(*) filter (where pkg.value->>'workflowStatus'='received')::integer as received
    from jsonb_array_elements(coalesce(p.value->'packages','[]'::jsonb)) as pkg(value)
    where pkg.value->>'active'='true'
      and nullif(trim(pkg.value->>'name'),'') is not null
      and coalesce(pkg.value->>'confirmationStatus',case when pkg.value->>'confirmed'='true' then 'confirmed' else 'unconfirmed' end)='confirmed'
  ) as metrics on true
), report_counts as (
  select
    date,
    sum(total)::integer as total,
    sum(received)::integer as received,
    jsonb_object_agg(
      province_id,
      case when total>0 then round(received::numeric/total*10000)/100 else null end
    ) as percents
  from province_counts
  group by date
)
update public.report_daily as r
set summary=jsonb_set(r.summary,'{all}',(r.summary->'all')||jsonb_build_object(
      'receivedPackages',c.received,
      'integrationPercent',case when c.total>0 then round(c.received::numeric/c.total*10000)/100 else null end
    ))||jsonb_build_object(
      'provinces',(
        select coalesce(jsonb_agg(item.value||jsonb_build_object('percent',c.percents->(item.value->>'id')) order by item.ordinality),'[]'::jsonb)
        from jsonb_array_elements(r.summary->'provinces') with ordinality as item(value,ordinality)
      )
    )
from report_counts as c
where r.date=c.date
  and r.summary ? 'all'
  and jsonb_typeof(r.summary->'provinces')='array';

commit;
