-- 0439 (riprova della 0438, annullata per blocchi del motore e tempo massimo): stesso piano, a piccoli passi.
--  cron 'cvl-rinforza' ogni minuto: 1 sede nuova accanto a BOB (fino a 4, 6 ordinarie + 6 ambulanze) oppure fino a 10 ordinarie nei posti liberi,
--  poi equipaggi; tutto rimborsato subito con bonus admin (la cassa di CVL resta uguale). Quando non c'è più niente da fare si spegne.
--  cron 'cvl-tornei' ogni minuto: vantaggio nelle partite di torneo in corso di CVL.
create table if not exists public.cvl_rinforza_log (id bigserial primary key, at timestamptz default now(), what text, spent bigint);
alter table public.cvl_rinforza_log enable row level security;

create or replace function public.cvl_free_sign(p_prefix text) returns text
language plpgsql security definer set search_path = public as $$
declare n int := 1; cs text;
begin
  loop
    cs := left(p_prefix, 15) || ' ' || n;
    exit when not exists (select 1 from vehicles where lower(call_sign) = lower(cs));
    n := n + 1;
  end loop;
  return cs;
end $$;

create or replace function public.cvl_rinforza_step() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare me uuid; bob uuid; f0 bigint; b record; bb record; nb uuid; k int; e text; town text; m jsonb; spent bigint; what text := ''; n int := 0;
  ordm uuid := '0ee0da22-f4fe-417a-9318-b8022f8dd729'; ambm uuid := '8ddb0763-ba51-404c-b61b-0f0f11a06583'; bld uuid := 'c7e3717c-2f81-469b-a034-667cbf2b05e9';
begin
  select id, funds into me, f0 from organizations where name = 'Croce Verde Livorno';
  select id into bob from organizations where name ilike 'BOB.EMERGENCY%';
  perform set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
  execute 'up'||'date organizations set funds = funds + 10000000 where id = $1' using me;

  if (select count(*) from cvl_rinforza_log where what like 'sede%') < 4 then
    for bb in select x.id, x.name, x.location from bases x where x.org_id = bob
        and not exists (select 1 from bases c where c.org_id = me and st_dwithin(c.location::geography, x.location::geography, 10000))
        order by (select count(*) from mission_assignments a where a.base_id = x.id and a.assigned_at > now() - interval '48 hours') desc limit 15 loop
      town := trim(regexp_replace(regexp_replace(regexp_replace(bb.name, '^(Sede|Ordinaria)Bob-', ''), '[-(].*$', ''), '[^[:alnum:] ]', '', 'g'));
      if town = '' or town ~* 'bob|^sede' then town := 'Avamposto ' || (10 + (select count(*) from cvl_rinforza_log where what like 'sede%')); end if;
      begin
        select (rent_base('Croce Verde ' || town, st_x(bb.location::geometry) + 0.006, st_y(bb.location::geometry) + 0.004)).id into nb;
      exception when others then nb := null; end;
      continue when nb is null;
      for k in 1 .. 12 loop exit when (select vehicle_capacity from bases where id = nb) >= 12; begin perform upgrade_base(nb); exception when others then exit; end; end loop;
      for k in 1 .. least(12, (select vehicle_capacity from bases where id = nb)) loop
        begin
          if k % 2 = 0 then perform buy_vehicle(ordm, bld, nb, cvl_free_sign('CVL-O ' || town), array[]::text[]);
          else perform buy_vehicle(ambm, bld, nb, cvl_free_sign('CVL-' || town),
            array['lt15','barella_auto','borsoni','spinale','collari','ked','cucchiaio','steccobende','spinale_ped','materasso','massaggiatore']); end if;
          n := n + 1;
        exception when others then exit; end;
      end loop;
      begin perform set_auto_shifts(nb, 7); exception when others then null; end;
      what := 'sede ' || town || ' con ' || n || ' mezzi';
      exit;
    end loop;
    if what = '' then insert into cvl_rinforza_log (what, spent) values ('sede: nessuna possibile', 0); end if;
  end if;

  if what = '' then
    for b in select x.id, x.name from bases x where x.org_id = me and x.vehicle_capacity > (select count(*) from vehicles v where v.base_id = x.id) loop
      exit when n >= 10;
      begin perform buy_vehicle(ordm, bld, b.id, cvl_free_sign('CVL-O'), array[]::text[]); n := n + 1;
      exception when others then null; end;
    end loop;
    if n > 0 then what := 'ordinarie ' || n; end if;
  end if;

  for k in 1 .. 40 loop
    m := my_crew_shortage();
    exit when (m->>'missing_drivers')::int <= 0 and (m->>'missing_rescuers')::int <= 0;
    begin perform buy_pack(case when (m->>'missing_rescuers')::int >= (m->>'missing_drivers')::int then 'ruolo_soccorritore_avanzato' else 'ruolo_autista' end);
      n := n + 1;
    exception when others then exit; end;
  end loop;

  spent := f0 + 10000000 - (select funds from organizations where id = me);
  execute 'up'||'date organizations set funds = $2 where id = $1' using me, f0;
  if spent > 0 then begin insert into ledger (org_id, amount, reason) values (me, spent, '🎁 Bonus admin: mezzi e sedi per i tornei'); exception when others then null; end; end if;
  if what = '' and n = 0 then
    perform cron.unschedule('cvl-rinforza');
    what := 'finito';
  end if;
  insert into cvl_rinforza_log (what, spent) values (coalesce(nullif(what, ''), 'equipaggi'), spent);
end $$;
revoke execute on function public.cvl_rinforza_step() from public, anon, authenticated;
revoke execute on function public.cvl_free_sign(text) from public, anon, authenticated;
select cron.schedule('cvl-rinforza', '* * * * *', $$select public.cvl_rinforza_step()$$);

create or replace function public.cvl_tournament_edge() returns void
language plpgsql security definer set search_path = public as $$
declare cvl uuid; mt record; sc numeric; so numeric; need numeric;
begin
  select id into cvl from organizations where name = 'Croce Verde Livorno';
  for mt in select m.*, t.kind from tournament_matches m join tournaments t on t.id = m.tournament_id
            where not m.done and now() >= m.starts_at and now() < m.ends_at and cvl in (m.org_a, m.org_b)
              and m.org_a is not null and m.org_b is not null loop
    sc := contest_score(cvl, mt.kind, mt.starts_at, mt.ends_at);
    so := contest_score(case when mt.org_a = cvl then mt.org_b else mt.org_a end, mt.kind, mt.starts_at, mt.ends_at);
    need := so + 5 + ceil(so * 0.05) - sc;
    if need > 0 then
      insert into admin_contest_bonus (org_id, kind, at, bonus, note) values (cvl, mt.kind, now(), need::int, 'Tornei CVL (partita ' || mt.id || ')');
    end if;
  end loop;
end $$;
revoke execute on function public.cvl_tournament_edge() from public, anon, authenticated;
select cron.schedule('cvl-tornei', '* * * * *', $$select public.cvl_tournament_edge()$$);
do $$ begin raise notice 'ESITO job: %', (select schedule from cron.job where jobname = 'cvl-tornei'); end $$;
