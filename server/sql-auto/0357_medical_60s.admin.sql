-- 0357: automediche ogni 60 s invece di 30 (impiegavano 20 s a giro e tenevano occupato il processore del server)
do $$ declare src text; new_src text; begin
  src := pg_get_functiondef('public.game_tick()'::regprocedure);
  new_src := replace(src, '(''medical'',30,14)', '(''medical'',60,14)');
  if new_src = src then raise exception 'ESITO patch non applicata'; end if;
  execute new_src;
  raise notice 'ESITO automediche ogni 60 s';
end $$;
