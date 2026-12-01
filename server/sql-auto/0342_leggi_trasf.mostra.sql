\pset pager off
\pset format unaligned
\pset tuples_only on
select '#### '||p.proname||E'\n'||regexp_replace(pg_get_functiondef(p.oid), E'\r', '', 'g') from pg_proc p
 where p.pronamespace = 'public'::regnamespace and pg_get_functiondef(p.oid) ilike '%fuori regione%';
select '## card base: '||count(*) filter (where base_id is not null)||' / '||count(*) from card_inventory where org_id = (select org_id from bases where id = '2f453c1b-51c6-4148-bbb8-e90db3742fd9');
do $$ declare o uuid; before int; after int; begin
  select org_id into o from bases where id = '2f453c1b-51c6-4148-bbb8-e90db3742fd9';
  select count(*) into before from mission_assignments where base_id = '2f453c1b-51c6-4148-bbb8-e90db3742fd9';
  perform auto_dispatch_org(o);
  select count(*) into after from mission_assignments where base_id = '2f453c1b-51c6-4148-bbb8-e90db3742fd9';
  raise notice 'ESITO prova invio automatico Barcellona: % nuovi', after - before;
  raise exception 'annullo la prova';
end $$;
