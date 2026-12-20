-- 0460: auto_medical: definizione e tempo per associazione (prova annullata)
select pg_get_functiondef('public.auto_medical'::regproc);
do $$ declare o record; t0 timestamptz; ms int; begin
  for o in select oo.id, oo.name from organizations oo where oo.auto_enabled and cardinality(oo.auto_base_ids) > 0 and oo.auto_paid_until > now()
             and exists (select 1 from vehicles v join vehicle_models vm on vm.id = v.model_id where v.org_id = oo.id and vm.automedica) loop
    t0 := clock_timestamp();
    begin
      set local statement_timeout = '25s';
      perform auto_medical(o.id);
      raise exception 'annulla';
    exception when others then null; end;
    ms := round(extract(epoch from clock_timestamp() - t0) * 1000);
    raise notice 'ESITO % : % ms (automediche %)', o.name, ms,
      (select count(*) from vehicles v join vehicle_models vm on vm.id = v.model_id where v.org_id = o.id and vm.automedica);
  end loop;
end $$;
