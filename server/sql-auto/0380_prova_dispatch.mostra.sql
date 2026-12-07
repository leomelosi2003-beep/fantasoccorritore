\pset pager off
\pset format unaligned
do $$ declare o record; n int; t0 timestamptz; e text;
begin
  for o in select oo.id, oo.name from organizations oo where oo.auto_enabled and cardinality(oo.auto_base_ids) > 0 and oo.auto_paid_until > now()
            order by (select count(*) from vehicles v where v.org_id = oo.id) desc limit 6 loop
    t0 := clock_timestamp();
    begin
      n := auto_dispatch_org(o.id);
      raise notice 'ESITO %: invii % in % ms, liberi %, servizi aperti entro 20 km di una sua sede aperta %', o.name, n, round(extract(epoch from clock_timestamp() - t0) * 1000),
        (select count(*) from vehicles v where v.org_id = o.id and v.status = 'disponibile' and v.base_id in (select unnest(auto_base_ids) from organizations where id = o.id)),
        (select count(*) from missions m where m.status = 'aperta' and m.expires_at > now() and m.category::text not in ('mare','grande_evento')
           and exists (select 1 from bases b where b.id in (select unnest(auto_base_ids) from organizations where id = o.id) and st_dwithin(b.location, m.location, 20000)));
    exception when others then get stacked diagnostics e = message_text; raise notice 'ESITO % ERRORE: %', o.name, e;
    end;
  end loop;
  raise exception 'fine prova (annullata)';
end $$;
