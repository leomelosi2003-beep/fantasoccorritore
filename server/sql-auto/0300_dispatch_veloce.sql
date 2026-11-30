-- 0300: l'invio automatico delle associazioni grandi (200 mezzi) impiegava 15 s a giro: per ogni mezzo controllava TUTTI i servizi
--       vicini e per ognuno tutti gli altri mezzi liberi. Ora ogni mezzo guarda solo i suoi 8 servizi più vicini (il resto lo prendono
--       gli altri mezzi, o lui al giro dopo). Regole di invio invariate.
do $$
declare src text; new_src text;
begin
  src := replace(pg_get_functiondef('public.auto_dispatch_org(uuid)'::regprocedure), E'\r\n', E'\n');
  new_src := replace(src, E'          offset 0) mm\n         where true', E'          limit 8) mm\n         where true');
  if (length(src) - length(replace(src, E'          offset 0) mm\n         where true', ''))) / length(E'          offset 0) mm\n         where true') <> 2 then
    raise exception 'ESITO patch dispatch non applicata (punti trovati diversi da 2)';
  end if;
  execute new_src;
  raise notice 'ESITO dispatch: ogni mezzo guarda i suoi 8 servizi più vicini';
end $$;
