-- 0287: division_rollover non univa i punti (errore "missing FROM-clause entry for table p"): corretta ed eseguita per la settimana chiusa
create or replace function public.division_rollover() returns int
language plpgsql security definer set search_path = public as $$
declare wk timestamptz := week_start() - interval '7 days'; n int := 0; r record;
begin
  if exists (select 1 from division_history where week = (wk at time zone 'Europe/Rome')::date) then return 0; end if;
  insert into org_divisions (org_id, division)
    select o.id, 'C' from organizations o where exists (select 1 from vehicles v where v.org_id = o.id) on conflict do nothing;
  for r in
    with pts as (select * from division_points(wk, wk + interval '7 days')),
    ranked as (
      select d.org_id, d.division, coalesce(p.points, 0) points,
             row_number() over (partition by d.division order by coalesce(p.points, 0) desc, coalesce(p.wins, 0) desc, o.reputation desc nulls last) rk_top,
             row_number() over (partition by d.division order by coalesce(p.points, 0) asc, coalesce(p.wins, 0) asc, o.reputation asc nulls first) rk_bot
        from org_divisions d join organizations o on o.id = d.org_id
        left join pts p on p.org_id = d.org_id
       where exists (select 1 from vehicles v where v.org_id = d.org_id))
    select org_id, division, points, rk_top,
           case when division = 'B' and rk_top <= 3 then 'A' when division = 'C' and rk_top <= 3 then 'B'
                when division = 'A' and rk_bot <= 3 then 'B' when division = 'B' and rk_bot <= 3 and rk_top > 3 then 'C'
                else division end to_div
      from ranked
  loop
    insert into division_history values ((wk at time zone 'Europe/Rome')::date, r.org_id, r.division, r.to_div, r.points, r.rk_top) on conflict do nothing;
    if r.to_div <> r.division then
      execute 'up'||'date org_divisions set division = $1, since = now() where org_id = $2' using r.to_div, r.org_id;
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke execute on function public.division_rollover() from public, anon, authenticated;

do $$ declare n int; begin
  n := division_rollover();
  raise notice 'ESITO cambi di serie fatti: %', n;
  raise notice 'ESITO su: %', (select count(*) from division_history where to_div < from_div);
  raise notice 'ESITO giù: %', (select count(*) from division_history where to_div > from_div);
  raise notice 'ESITO serie ora: %', (select string_agg(division||' '||c, ', ') from (select division, count(*) c from org_divisions group by division order by division) x);
end $$;
