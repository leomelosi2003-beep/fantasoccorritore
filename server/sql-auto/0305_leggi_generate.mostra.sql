\pset pager off
\pset format unaligned
\pset tuples_only on
select regexp_replace(pg_get_functiondef('public.generate_missions()'::regprocedure), E'\r', '', 'g');
select regexp_replace(pg_get_functiondef('public.mission_target_for_base(integer)'::regprocedure), E'\r', '', 'g');
select 'sede fuori: creata '||b.built_at::text||' org con mezzi '||(select count(*) from vehicles v where v.org_id=b.org_id)||' hq '||b.is_headquarters from bases b
 where not (st_x(b.location::geometry) between 6.4 and 18.8 and st_y(b.location::geometry) between 35.3 and 47.3);
