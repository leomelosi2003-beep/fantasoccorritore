-- 0320 (riprova della 0319): riepilogo di fine stagione per tutti + stagioni passate consultabili (la classifica veloce si azzera a inizio mese).
--       season_final = fotografia definitiva del mese per ogni associazione (non si cancella), calcolata una volta a fine mese.
create table if not exists public.season_final (
  season date not null, org_id uuid not null, name text, logo_url text, type text,
  rank int, rank_pv int, points bigint not null default 0, per_vehicle numeric not null default 0, vehicles int not null default 0,
  services int not null default 0, reds int not null default 0, yellows int not null default 0, greens int not null default 0,
  maxi int not null default 0, fires int not null default 0, mare int not null default 0, pc int not null default 0,
  objectives int not null default 0, earned bigint not null default 0, km numeric not null default 0, best_day date, best_day_n int,
  primary key (season, org_id));
alter table public.season_final enable row level security;
drop policy if exists season_final_read on public.season_final;
create policy season_final_read on public.season_final for select to authenticated using (true);
grant select on public.season_final to authenticated;

create or replace function public.build_season_final(p_season date) returns int
language plpgsql security definer set search_path = public as $$
declare f timestamptz := (p_season::timestamp at time zone 'Europe/Rome'); t timestamptz := ((p_season + interval '1 month')::timestamp at time zone 'Europe/Rome'); n int;
begin
  execute 'de'||'lete from season_final where season = $1' using p_season;
  with a as (
    select a.org_id, a.reward_funds, a.distance_km, a.completed_at, m.code::text code, m.category::text cat, m.event_id, m.venue
      from mission_assignments a join missions m on m.id = a.mission_id
     where a.status = 'conclusa' and a.completed_at >= f and a.completed_at < t and not a.support),
  s as (
    select org_id, count(*)::int services,
           sum(case when cat = 'grande_evento' and event_id is null then 5 when code = 'rosso' then 3 when code = 'giallo' then 2 else 1 end)::bigint p,
           count(*) filter (where code = 'rosso')::int reds, count(*) filter (where code = 'giallo')::int yellows, count(*) filter (where code = 'verde')::int greens,
           count(*) filter (where cat = 'grande_evento' and event_id is null and coalesce(venue, '') not in ('AIB', 'PC'))::int maxi,
           count(*) filter (where cat = 'grande_evento' and event_id is null and venue = 'AIB')::int fires,
           count(*) filter (where cat = 'mare')::int mare,
           count(*) filter (where cat = 'grande_evento' and event_id is null and venue = 'PC')::int pc,
           coalesce(sum(reward_funds), 0)::bigint earned, round(coalesce(sum(distance_km), 0), 0) km
      from a group by org_id),
  d as (
    select distinct on (org_id) org_id, (completed_at at time zone 'Europe/Rome')::date dd, count(*)::int c
      from a group by org_id, 2 order by org_id, 3 desc),
  o2 as (select c.org_id, count(*)::int n from objective_claims c where c.claimed_at >= f and c.claimed_at < t group by c.org_id),
  v as (select org_id, count(*)::int n from vehicles group by org_id),
  rows_ as (
    select o.id org_id, o.name, o.logo_url, o.type::text type, coalesce(s.p, 0) + coalesce(o2.n, 0) * 20 points,
           coalesce(v.n, 0) veh, s.services, s.reds, s.yellows, s.greens, s.maxi, s.fires, s.mare, s.pc, s.earned, s.km, o2.n objn, d.dd, d.c
      from organizations o left join s on s.org_id = o.id left join o2 on o2.org_id = o.id left join v on v.org_id = o.id left join d on d.org_id = o.id
     where s.org_id is not null or o2.org_id is not null)
  insert into season_final (season, org_id, name, logo_url, type, points, per_vehicle, vehicles, services, reds, yellows, greens, maxi, fires, mare, pc,
                            objectives, earned, km, best_day, best_day_n)
  select p_season, r.org_id, r.name, r.logo_url, r.type, r.points, round(r.points::numeric / greatest(3, r.veh), 1), r.veh,
         coalesce(r.services, 0), coalesce(r.reds, 0), coalesce(r.yellows, 0), coalesce(r.greens, 0), coalesce(r.maxi, 0), coalesce(r.fires, 0),
         coalesce(r.mare, 0), coalesce(r.pc, 0), coalesce(r.objn, 0), coalesce(r.earned, 0), coalesce(r.km, 0), r.dd, r.c
    from rows_ r;
  get diagnostics n = row_count;
  execute 'up'||'date season_final sf set rank = x.rk, rank_pv = x.rkpv from (select org_id, rank() over (order by points desc) rk,
     rank() over (order by per_vehicle desc, points desc) rkpv from season_final where season = $1) x where sf.season = $1 and sf.org_id = x.org_id' using p_season;
  return n;
end $$;
revoke execute on function public.build_season_final(date) from public, anon, authenticated;

-- mesi disponibili
create or replace function public.season_list() returns table(season date, orgs int, mine boolean)
language sql stable security definer set search_path = public as $$
  select season, count(*)::int, bool_or(org_id = my_org_id()) from season_final group by season order by season desc
$$;

-- riepilogo di una stagione per la mia associazione (o per un'altra, se indicata)
create or replace function public.season_recap(p_season date default null, p_org uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s date := coalesce(p_season, (select max(season) from season_final)); me uuid := coalesce(p_org, my_org_id()); r jsonb; tot int;
begin
  if s is null then return null; end if;
  select count(*) into tot from season_final where season = s;
  select to_jsonb(sf) into r from season_final sf where sf.season = s and sf.org_id = me;
  return jsonb_build_object(
    'season', s, 'orgs', tot, 'me', r,
    'podium', (select coalesce(jsonb_agg(jsonb_build_object('org_id', org_id, 'name', name, 'logo_url', logo_url, 'points', points, 'rank', rank) order by rank), '[]')
                 from (select * from season_final where season = s order by rank limit 3) x),
    'revelation', (select jsonb_build_object('name', name, 'logo_url', logo_url, 'per_vehicle', per_vehicle) from season_final
                    where season = s and points >= 300 order by per_vehicle desc, points desc limit 1),
    'totals', (select jsonb_build_object('services', sum(services), 'reds', sum(reds), 'maxi', sum(maxi), 'fires', sum(fires), 'mare', sum(mare), 'earned', sum(earned))
                 from season_final where season = s),
    'prizes', (select coalesce(jsonb_agg(to_jsonb(p) - 'org_id' - 'season'), '[]') from season_prizes p where p.season = s and p.org_id = me),
    'divisions', (select coalesce(jsonb_agg(jsonb_build_object('week', week, 'from', from_div, 'to', to_div, 'rank', rank) order by week), '[]')
                    from division_history h where h.org_id = me and h.week >= s - 7 and h.week < (s + interval '1 month')::date),
    'tournaments', (select jsonb_build_object('won', count(*) filter (where winner_org = me), 'final', count(*) filter (where runner_org = me))
                      from tournaments where starts_at >= (s::timestamp at time zone 'Europe/Rome') and starts_at < ((s + interval '1 month')::timestamp at time zone 'Europe/Rome')),
    'division_now', (select division from org_divisions where org_id = me));
end $$;
grant execute on function public.season_recap(date, uuid) to authenticated;
grant execute on function public.season_list() to authenticated;

-- la chiusura del mese ora salva anche la fotografia definitiva
do $$
declare src text; new_src text;
begin
  src := replace(pg_get_functiondef('public.close_season(date)'::regprocedure), E'\r\n', E'\n');
  if position('build_season_final' in src) > 0 then return; end if;
  new_src := regexp_replace(src, '(perform close_alliance_season\(p_season\);)', 'perform build_season_final(p_season); \1');
  if new_src = src then raise exception 'ESITO patch close_season non applicata'; end if;
  execute new_src;
end $$;

do $$ declare n int; begin
  n := build_season_final(date '2026-11-01');
  raise notice 'ESITO stagione novembre salvata: % associazioni, primo: % (% punti)', n,
    (select name from season_final where season = date '2026-11-01' and rank = 1 limit 1), (select points from season_final where season = date '2026-11-01' and rank = 1 limit 1);
end $$;
