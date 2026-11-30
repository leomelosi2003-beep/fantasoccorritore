-- misura (e poi annulla) auto_dispatch_org e auto_medical per ogni associazione
set pg_stat_statements.track = 'all';
do $$ declare o record; t0 timestamptz; a int; b int; tot_a int := 0; tot_b int := 0;
begin
  for o in select id, (select count(*) from vehicles v where v.org_id = organizations.id) nv from organizations where cardinality(coalesce(auto_base_ids,'{}')) > 0 order by 2 desc loop
    t0 := clock_timestamp(); perform auto_dispatch_org(o.id); a := extract(epoch from clock_timestamp() - t0) * 1000;
    t0 := clock_timestamp(); perform auto_medical(o.id); b := extract(epoch from clock_timestamp() - t0) * 1000;
    tot_a := tot_a + a; tot_b := tot_b + b;
    raise notice 'ESITO mezzi % dispatch % ms medical % ms', o.nv, a, b;
  end loop;
  raise notice 'ESITO totale dispatch % ms medical % ms', tot_a, tot_b;
  raise exception 'ESITO annullato (era solo una misura)';
end $$;
