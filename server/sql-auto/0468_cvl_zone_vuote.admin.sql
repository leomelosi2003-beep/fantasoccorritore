-- 0468: richiesta di Leonardo: Croce Verde Livorno al livello di BOB nei verdi. BOB fa più servizi perché ha sedi sparse (ogni sede isolata
--       riceve i suoi servizi), quelle di CVL sono raggruppate tra Livorno e Pisa e se li dividono. Cron 'cvl-espansione' ogni minuto:
--       1 sede in affitto vicino a un ospedale senza NESSUNA sede entro 25 km (fino a 12 sedi), 10 ambulanze Sprinter col kit completo,
--       turni 8-24, equipaggi. Tutto rimborsato subito con bonus admin (la cassa di CVL resta uguale). Poi si spegne da solo.
create table if not exists public.cvl_espansione_log (id bigserial primary key, at timestamptz default now(), what text, spent bigint);
alter table public.cvl_espansione_log enable row level security;

create or replace function public.cvl_espansione_step() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare me uuid; f0 bigint; h record; nb uuid; k int; n int := 0; town text; m jsonb; spent bigint; v_what text := '';
  ambm uuid := '8ddb0763-ba51-404c-b61b-0f0f11a06583'; bld uuid := 'c7e3717c-2f81-469b-a034-667cbf2b05e9'; hq geography;
begin
  select id, funds into me, f0 from organizations where name = 'Croce Verde Livorno';
  select b.location into hq from bases b where b.org_id = me order by b.built_at limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
  execute 'up'||'date organizations set funds = funds + 8000000 where id = $1' using me;

  if (select count(*) from cvl_espansione_log l where l.what like 'sede %') < 12 then
    for h in select hh.id, hh.name, hh.location from hospitals hh
              where not exists (select 1 from bases b where st_dwithin(b.location, hh.location, 25000))
              order by st_distance(hh.location, hq) limit 20 loop
      town := trim(regexp_replace(regexp_replace(h.name, '^(Ospedale|Presidio Ospedaliero|Presidio|Nuovo Ospedale|Policlinico|Azienda Ospedaliera|P\.O\.)\s+((di|del|della|dei|degli)\s+)?', '', 'i'), '[^[:alnum:] ''.]', '', 'g'));
      town := left(coalesce(nullif(town, ''), 'Avamposto ' || h.id), 28);
      begin
        select (rent_base('Croce Verde ' || town, st_x(h.location::geometry) + 0.01, st_y(h.location::geometry) + 0.006)).id into nb;
      exception when others then nb := null; end;
      continue when nb is null;
      for k in 1 .. 12 loop exit when (select vehicle_capacity from bases where id = nb) >= 10; begin perform upgrade_base(nb); exception when others then exit; end; end loop;
      for k in 1 .. least(10, (select vehicle_capacity from bases where id = nb)) loop
        begin
          perform buy_vehicle(ambm, bld, nb, cvl_free_sign('CVL-' || left(town, 10)),
            array['lt15','barella_auto','borsoni','spinale','collari','ked','cucchiaio','steccobende','spinale_ped','materasso','massaggiatore']);
          n := n + 1;
        exception when others then exit; end;
      end loop;
      begin perform set_auto_shifts(nb, 7); exception when others then null; end;
      v_what := 'sede ' || town || ' con ' || n || ' ambulanze';
      exit;
    end loop;
    if v_what = '' then insert into cvl_espansione_log (what, spent) values ('sede %: nessuna possibile', 0); end if;
  end if;

  for k in 1 .. 40 loop
    m := my_crew_shortage();
    exit when (m->>'missing_drivers')::int <= 0 and (m->>'missing_rescuers')::int <= 0;
    begin perform buy_pack(case when (m->>'missing_rescuers')::int >= (m->>'missing_drivers')::int then 'ruolo_soccorritore_avanzato' else 'ruolo_autista' end);
      n := n + 1;
    exception when others then exit; end;
  end loop;

  spent := f0 + 8000000 - (select funds from organizations where id = me);
  execute 'up'||'date organizations set funds = $2 where id = $1' using me, f0;
  if spent > 0 then begin insert into ledger (org_id, amount, reason) values (me, spent, '🎁 Bonus admin: sedi nuove in zone libere'); exception when others then null; end; end if;
  if v_what = '' and n = 0 then perform cron.unschedule('cvl-espansione'); v_what := 'finito'; end if;
  insert into cvl_espansione_log (what, spent) values (coalesce(nullif(v_what, ''), 'equipaggi'), spent);
end $$;
revoke execute on function public.cvl_espansione_step() from public, anon, authenticated;
select cron.schedule('cvl-espansione', '* * * * *', $$select public.cvl_espansione_step()$$);
do $$ begin raise notice 'ESITO espansione avviata'; end $$;
