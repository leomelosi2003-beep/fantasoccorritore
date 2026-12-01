-- misura (e annulla) vecchio e nuovo invio automatico sulle associazioni più grandi
do $$ declare o record; t0 timestamptz; a int; b int; na int; nb int; ta int := 0; tb int := 0; sa int := 0; sb int := 0;
begin
  for o in select oo.id, (select count(*) from vehicles v where v.org_id = oo.id) nv from organizations oo
            where oo.auto_enabled and cardinality(oo.auto_base_ids) > 0 and oo.auto_paid_until > now() order by 2 desc limit 8 loop
    t0 := clock_timestamp(); begin na := auto_dispatch_org_old(o.id); raise exception 'x'; exception when others then null; end; a := extract(epoch from clock_timestamp() - t0) * 1000;
    t0 := clock_timestamp(); begin nb := auto_dispatch_org(o.id); raise exception 'x'; exception when others then null; end; b := extract(epoch from clock_timestamp() - t0) * 1000;
    ta := ta + a; tb := tb + b;
    raise notice 'ESITO mezzi %: vecchio % ms, nuovo % ms', o.nv, a, b;
  end loop;
  raise notice 'ESITO totale: vecchio % ms, nuovo % ms', ta, tb;
end $$;
