-- 0335: elisoccorso, al massimo 3 elicotteri in volo insieme per associazione (la 0333 non era stata applicata)
do $$
declare src text; new_src text;
begin
  src := replace(pg_get_functiondef('public.call_helicopter(uuid)'::regprocedure), E'\r\n', E'\n');
  if position('HELI_MAX3' in src) > 0 then return; end if;
  new_src := replace(src, '  select * into m from missions where id = p_mission for update;',
'  if (select count(*) from mission_assignments x where x.org_id = me and x.heli and x.status in (''in_viaggio'', ''sul_posto'')) >= 3 then
    raise exception ''HELI_MAX3''; end if;
  select * into m from missions where id = p_mission for update;');
  if new_src = src then raise exception 'ESITO patch elisoccorso non applicata'; end if;
  execute new_src;
  raise notice 'ESITO elisoccorso: massimo 3 in volo';
end $$;
