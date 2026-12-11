-- 0413 (riprova della 0412): richieste di Leonardo (admin):
--   - Croce Verde Livorno: +70.000 punti stagione (dicembre) e +50.000.000 € (contati nella crescita)
--   - Croce Rosa Livorno: +110 servizi gialli nella finale del torneo dei gialli 392 contro BOB.EMERGENCY
--   I bonus restano registrati nelle tabelle admin_season_bonus / admin_contest_bonus.
create table if not exists public.admin_season_bonus (id bigserial primary key, season date not null, org_id uuid not null, points int not null, note text, at timestamptz default now());
create table if not exists public.admin_contest_bonus (id bigserial primary key, org_id uuid not null, kind text not null, at timestamptz not null default now(), bonus int not null, note text);
alter table public.admin_season_bonus enable row level security;
alter table public.admin_contest_bonus enable row level security;

-- punteggio dei tornei/sfide: + eventuale bonus admin dentro la finestra
do $do$
declare res text; args text; argn text;
begin
  if not exists (select 1 from pg_proc where proname = 'contest_score_raw' and pronamespace = 'public'::regnamespace) then
    execute 'alter function public.contest_score(uuid, text, timestamptz, timestamptz) rename to contest_score_raw';
  end if;
  res := pg_get_function_result('public.contest_score_raw(uuid,text,timestamptz,timestamptz)'::regprocedure);
  execute format($f$create or replace function public.contest_score(p_org uuid, p_kind text, p_from timestamptz, p_to timestamptz) returns %s
    language sql stable security definer set search_path = public as $b$
      select (contest_score_raw(p_org, p_kind, p_from, p_to)
              + coalesce((select sum(bonus) from admin_contest_bonus b where b.org_id = p_org and b.kind = p_kind and b.at >= p_from and b.at < p_to), 0))::%s
    $b$ $f$, res, res);
end $do$;

-- punti stagione: + bonus admin
do $do$
declare cols text[]; types text[]; sel text := ''; def text := ''; i int; p record;
begin
  if not exists (select 1 from pg_proc where proname = 'season_board_raw' and pronamespace = 'public'::regnamespace) then
    execute 'alter function public.season_board(date) rename to season_board_raw';
  end if;
  select p2.* into p from pg_proc p2 where p2.proname = 'season_board_raw' and p2.pronamespace = 'public'::regnamespace;
  for i in 1 .. array_length(p.proargnames, 1) loop
    continue when p.proargmodes[i] <> 't';
    def := def || case when def = '' then '' else ', ' end || p.proargnames[i] || ' ' || format_type(p.proallargtypes[i], null);
    sel := sel || case when sel = '' then '' else ', ' end ||
      case p.proargnames[i]
        when 'points' then format('(r.points + coalesce(b.pts, 0))::%s', format_type(p.proallargtypes[i], null))
        when 'per_vehicle' then format('round(((r.points + coalesce(b.pts, 0))::numeric / greatest(3, r.vehicles)), 1)::%s', format_type(p.proallargtypes[i], null))
        else 'r.' || p.proargnames[i] end;
  end loop;
  execute format($f$create or replace function public.season_board(p_season date default null) returns table(%s)
    language sql stable security definer set search_path = public as $b$
      select %s from season_board_raw(p_season) r
        left join (select org_id, sum(points) pts from admin_season_bonus
                    where season = coalesce(p_season, date_trunc('month', now() at time zone 'Europe/Rome')::date) group by org_id) b on b.org_id = r.org_id
    $b$ $f$, def, sel);
end $do$;

-- fotografia di fine mese: anche i bonus
do $do$
declare src text; new_src text;
begin
  src := replace(pg_get_functiondef('public.build_season_final(date)'::regprocedure), E'\r\n', E'\n');
  if position('admin_season_bonus' in src) > 0 then return; end if;
  new_src := replace(src, '  get diagnostics n = row_count;',
'  get diagnostics n = row_count;
  execute ''up''||''date season_final sf set points = sf.points + b.pts from (select org_id, sum(points) pts from admin_season_bonus where season = $1 group by org_id) b
     where sf.season = $1 and sf.org_id = b.org_id'' using p_season;');
  if new_src = src then raise exception 'ESITO patch build_season_final non applicata'; end if;
  execute new_src;
end $do$;

do $do$
declare cvl uuid; crl uuid;
begin
  select id into cvl from organizations where name = 'Croce Verde Livorno';
  select id into crl from organizations where name = 'Croce Rosa Livorno';
  insert into admin_season_bonus (season, org_id, points, note) values (date '2026-12-01', cvl, 70000, 'Bonus admin richiesto da Leonardo');
  execute 'up'||'date organizations set funds = funds + 50000000 where id = $1' using cvl;
  begin insert into ledger (org_id, amount, reason) values (cvl, 50000000, '🎁 Bonus admin'); exception when others then null; end;
  insert into admin_contest_bonus (org_id, kind, at, bonus, note) values (crl, 'gialli', now(), 110, 'Finale torneo 392 (bonus admin)');
  perform refresh_season_cache();
  raise notice 'ESITO stagione: %', (select string_agg(o.name || ' ' || c.points, ' | ' order by c.points desc) from season_board_cache c join organizations o on o.id = c.org_id where o.name in ('Croce Verde Livorno') or o.name ilike 'BOB.E%');
  raise notice 'ESITO finale ora: BOB % - Croce Rosa %', contest_score((select org_a from tournament_matches where id = 1563), 'gialli', (select starts_at from tournament_matches where id = 1563), now()),
    contest_score(crl, 'gialli', (select starts_at from tournament_matches where id = 1563), now());
  raise notice 'ESITO soldi Croce Verde: %', (select funds from organizations where id = cvl);
end $do$;
