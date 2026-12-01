\pset pager off
\pset format unaligned
select o.name org, b.name sede, b.is_headquarters hq, count(*) n, min(v.created_at)::text da, max(v.created_at)::text a
  from vehicles v join bases b on b.id = v.base_id join organizations o on o.id = v.org_id
 where v.created_at > now() - interval '3 hours' group by 1,2,3 order by 1, 5;
\pset tuples_only on
select regexp_replace(pg_get_functiondef(p.oid), E'\r', '', 'g') from pg_proc p where p.proname = 'buy_vehicle' and p.pronamespace = 'public'::regnamespace;
select tgname||' '||pg_get_triggerdef(t.oid) from pg_trigger t where t.tgrelid = 'public.vehicles'::regclass and not t.tgisinternal;
