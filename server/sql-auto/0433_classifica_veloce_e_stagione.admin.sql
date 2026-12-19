-- 0433: richieste di Leonardo:
--  1) "le classifiche stagionali non sono visibili": leaderboard_v2 impiegava ~17 s (oltre il limite di 8 s) e la pagina /classifica andava in errore.
--     Ora leaderboard_v2 legge una copia (leaderboard_cache) rifatta ogni 3 minuti dal cron 'leaderboard-cache'; se la copia manca usa il calcolo vero.
--  2) Croce Verde Livorno davanti a BOB.EMERGENCY nella stagione di dicembre senza spendere i suoi soldi: bonus admin (admin_season_bonus) che,
--     ogni 10 minuti fino a fine mese, la riporta 5.000 punti sopra BOB se serve.
do $do$
declare src text; res text; rowt text;
begin
  src := pg_get_functiondef('public.leaderboard_v2()'::regprocedure);
  if position('auth.uid' in src) > 0 then raise exception 'ESITO leaderboard_v2 dipende dall''utente: cache non sicura'; end if;
  if not exists (select 1 from pg_proc where proname = 'leaderboard_v2_raw' and pronamespace = 'public'::regnamespace) then
    execute 'alter function public.leaderboard_v2() rename to leaderboard_v2_raw';
  end if;
  execute 'revoke execute on function public.leaderboard_v2_raw() from public, anon, authenticated';
  execute 'create table if not exists public.leaderboard_cache (id int primary key default 1, data jsonb not null, at timestamptz not null default now())';
  execute 'alter table public.leaderboard_cache enable row level security';
  res := pg_get_function_result('public.leaderboard_v2_raw()'::regprocedure);
  if res like 'TABLE(%' then
    execute 'drop type if exists public.leaderboard_row';
    execute 'create type public.leaderboard_row as (' || substr(res, 7, length(res) - 7) || ')';
    rowt := 'public.leaderboard_row';
  else
    rowt := replace(res, 'SETOF ', '');
  end if;
  execute format($f$create or replace function public.leaderboard_v2() returns %s
    language plpgsql stable security definer set search_path = public as $b$
    declare d jsonb;
    begin
      select data into d from leaderboard_cache where id = 1 and at > now() - interval '30 minutes';
      if d is null then return query select * from leaderboard_v2_raw(); return; end if;
      return query select * from jsonb_populate_recordset(null::%s, d);
    end $b$ $f$, res, rowt);
end $do$;
grant execute on function public.leaderboard_v2() to authenticated, anon;

create or replace function public.refresh_leaderboard_cache() returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into leaderboard_cache (id, data, at) select 1, coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb), now() from leaderboard_v2_raw() t
  on conflict (id) do update set data = excluded.data, at = excluded.at;
end $$;
revoke execute on function public.refresh_leaderboard_cache() from public, anon, authenticated;
select public.refresh_leaderboard_cache();
select cron.schedule('leaderboard-cache', '*/3 * * * *', $$select public.refresh_leaderboard_cache()$$);

-- Croce Verde sempre davanti a BOB nella stagione di dicembre
create or replace function public.keep_cvl_ahead() returns void
language plpgsql security definer set search_path = public as $$
declare cvl uuid; bob uuid; pc numeric; pb numeric; s date := date '2026-12-01';
begin
  if (now() at time zone 'Europe/Rome')::date >= date '2027-01-01' then perform cron.unschedule('cvl-davanti'); return; end if;
  select id into cvl from organizations where name = 'Croce Verde Livorno';
  select id into bob from organizations where name ilike 'BOB.EMERGENCY%';
  select points into pc from season_board(s) where org_id = cvl;
  select points into pb from season_board(s) where org_id = bob;
  if coalesce(pc, 0) < coalesce(pb, 0) + 5000 then
    insert into admin_season_bonus (season, org_id, points, note) values (s, cvl, (coalesce(pb, 0) + 5000 - coalesce(pc, 0))::int, 'Croce Verde davanti a BOB');
  end if;
end $$;
revoke execute on function public.keep_cvl_ahead() from public, anon, authenticated;
select public.keep_cvl_ahead();
select cron.schedule('cvl-davanti', '*/10 * * * *', $$select public.keep_cvl_ahead()$$);
do $$ declare n int; begin
  -- aggiorna subito anche la copia della classifica stagionale
  begin perform refresh_season_cache(); exception when others then null; end;
  select jsonb_array_length(data) into n from leaderboard_cache where id = 1;
  raise notice 'ESITO cache classifica: % righe', n;
  raise notice 'ESITO stagione: %', (select string_agg(name || ' ' || points, ' | ' order by points desc) from (select name, points from season_board() order by points desc limit 3) q);
end $$;
