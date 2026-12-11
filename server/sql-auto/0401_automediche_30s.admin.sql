-- 0401: automediche di nuovo ogni 30 s (con 60 s arrivavano tardi e perdevano i servizi: da ~4.300 a ~3.000 invii al giorno)
do $$ declare src text; new_src text; begin
  src := pg_get_functiondef('public.game_tick()'::regprocedure);
  new_src := replace(src, '(''medical'',60,14)', '(''medical'',30,14)');
  if new_src = src then raise exception 'ESITO patch non applicata'; end if;
  execute new_src;
  raise notice 'ESITO automediche ogni 30 s';
end $$;
