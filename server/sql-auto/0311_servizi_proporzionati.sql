-- 0311: troppi servizi. Dalla 0284 ogni sede contava i servizi entro 8 km ma li faceva nascere fino a 12 km:
--       quelli tra 8 e 12 km non venivano contati e la sede continuava a crearne. Ora nascono entro 8 km (come il conteggio),
--       anche quelli "a caso". Il numero per sede segue sempre quante sedi ci sono nella zona.
do $$
declare src text; new_src text; before_n int;
begin
  select count(*) into before_n from missions where status = 'aperta' and expires_at > now() and category <> 'mare';
  src := replace(pg_get_functiondef('public.generate_missions()'::regprocedure), E'\r\n', E'\n');
  new_src := replace(src, 'generate_missions_near(r.id, least(v_need, budget, 10)::int, 12000)', 'generate_missions_near(r.id, least(v_need, budget, 10)::int, 7500)');
  new_src := replace(new_src, 'n := n + generate_missions_near(v_base, 1);', 'n := n + generate_missions_near(v_base, 1, 7500);');
  if position('::int, 7500)' in new_src) = 0 or position('(v_base, 1, 7500)' in new_src) = 0 then raise exception 'ESITO patch non applicata'; end if;
  execute new_src;
  raise notice 'ESITO servizi aperti adesso: %, sedi: %', before_n, (select count(*) from bases);
end $$;
