-- 0355: "canceling statement due to statement timeout" quando un giocatore manda un mezzo.
--       L'invio automatico (e quello delle automediche) di TUTTE le associazioni girava in un'unica transazione da 30-90 s:
--       i servizi/mezzi già toccati restavano bloccati fino alla fine e l'invio del giocatore aspettava oltre 8 s.
--       Ora si salva (commit) dopo ogni associazione: i blocchi durano solo il tempo di quell'associazione.
create or replace function public.run_tick_org(p_task text, p_org uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_task = 'dispatch' then perform auto_dispatch_org(p_org);
  elsif p_task = 'medical' then perform auto_medical(p_org);
  end if;
exception when others then
  raise warning 'tick % per % fallito: %', p_task, p_org, sqlerrm;
end $$;
revoke execute on function public.run_tick_org(text, uuid) from public, anon, authenticated;

create or replace procedure public.game_tick()
language plpgsql as $procedure$
declare r record; o record; v_last timestamptz; t0 timestamptz; ms int;
begin
  if not pg_try_advisory_lock(hashtext('game_tick')) then return; end if;
  for r in select * from (values
      ('races',30,1),('complete',30,2),('dispatch',30,3),('missions',120,4),('maint',60,5),
      ('wake',60,6),('charge_auto',60,7),('recharge',180,8),('auctions',300,9),('base_auctions',300,10),
      ('transfers',300,11),('events',300,12),('parse',300,13),('medical',30,14),('wealth',3600,15),('sea',120,16),('fires',60,17)) v(task, every, ord) order by ord loop
    select t.last_run into v_last from public.tick_state t where t.task = r.task;
    if v_last is null or v_last <= clock_timestamp() - make_interval(secs => r.every - 3) then
      t0 := clock_timestamp();
      if r.task = 'dispatch' then
        for o in select oo.id from public.organizations oo
                  where oo.auto_enabled and cardinality(oo.auto_codes) > 0 and cardinality(oo.auto_base_ids) > 0 and oo.auto_paid_until > now()
                    and mod(abs(hashtext(oo.id::text)), 3) = mod((extract(epoch from now()) / 30)::bigint, 3)
                  order by random() loop
          perform public.run_tick_org('dispatch', o.id);
          commit;
        end loop;
      elsif r.task = 'medical' then
        for o in select oo.id from public.organizations oo
                  where oo.auto_enabled and cardinality(oo.auto_base_ids) > 0 and oo.auto_paid_until > now()
                    and exists (select 1 from public.vehicles v join public.vehicle_models vm on vm.id = v.model_id where v.org_id = oo.id and vm.automedica)
                  order by random() loop
          perform public.run_tick_org('medical', o.id);
          commit;
        end loop;
      else
        perform public.run_tick_task(r.task);
      end if;
      insert into public.tick_state values (r.task, clock_timestamp())
        on conflict (task) do update set last_run = excluded.last_run;
      ms := round(extract(epoch from clock_timestamp() - t0) * 1000);
      if ms >= 1500 then insert into public.tick_log (task, ms) values (r.task, ms); end if;
      commit;
    end if;
  end loop;
  execute 'de'||'lete from public.tick_log where at < now() - interval ''3 days''';
  commit;
  perform pg_advisory_unlock(hashtext('game_tick'));
end $procedure$;
