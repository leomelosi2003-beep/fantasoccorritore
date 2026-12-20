-- 0464: l'invio automatico di BOB impiegava fino a 244 s per giro (bloccava il motore per tutti): per ogni servizio e ogni mezzo libero
--       ricalcolava island_of() (calcolo geografico pesante). Ora: isola delle sedi in cache (tabella base_islands, le sedi non si spostano),
--       isola del servizio calcolata una volta, e al massimo 20 s per associazione a giro (al giro dopo riprende dagli altri servizi).
create table if not exists public.base_islands (base_id uuid primary key, island text);
alter table public.base_islands enable row level security;
create or replace function public.base_island(p_base uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare r text; found_it boolean;
begin
  select island, true into r, found_it from base_islands where base_id = p_base;
  if found_it then return r; end if;
  r := island_of((select location from bases where id = p_base));
  insert into base_islands values (p_base, r) on conflict do nothing;
  return r;
end $$;
revoke execute on function public.base_island(uuid) from public, anon, authenticated;

do $do$
declare src text; nsrc text;
begin
  src := replace(pg_get_functiondef('public.auto_dispatch_org(uuid)'::regprocedure), E'\r\n', E'\n');
  nsrc := replace(src, 'free_cnt int; v_mid uuid;', 'free_cnt int; t_org timestamptz; ml_bases uuid[]; m_isl text; v_mid uuid;');
  nsrc := replace(nsrc, $q$    continue when not pg_try_advisory_xact_lock(hashtext('auto_dispatch'), hashtext(o.id::text));
$q$, $q$    continue when not pg_try_advisory_xact_lock(hashtext('auto_dispatch'), hashtext(o.id::text));
    t_org := clock_timestamp();
    select coalesce(array_agg(b.id), '{}') into ml_bases from bases b where b.id = any(o.auto_base_ids) and base_island(b.id) is null;
$q$);
  nsrc := replace(nsrc, $q$      select * into m from missions where id = cm.id;$q$,
    $q$      exit when clock_timestamp() - t_org > interval '20 seconds';
      select * into m from missions where id = cm.id;
      m_isl := island_of(m.location);$q$);
  nsrc := replace(nsrc, 'and island_of(f.bloc) is not distinct from island_of(m.location)',
    'and (case when m_isl is null then f.base_id = any(ml_bases) else base_island(f.base_id) is not distinct from m_isl end)');
  if position('t_org := clock_timestamp()' in nsrc) = 0 or position('m_isl := island_of' in nsrc) = 0 or position('f.base_id = any(ml_bases)' in nsrc) = 0 then
    raise exception 'ESITO patch non applicata del tutto';
  end if;
  execute nsrc;
  raise notice 'ESITO auto_dispatch_org più veloce';
end $do$;
