-- 0358: niente più teste di serie: gli scontri del primo turno sono sorteggiati (sempre lo stesso sorteggio per lo stesso torneo,
--       così il tabellone mostrato prima dell'inizio non cambia). I più forti possono incontrarsi già al primo turno.
create or replace function public.tournament_pair(p_ids uuid[], p_salt text) returns table(slot int, a uuid, b uuid)
language plpgsql immutable as $$
declare n int := coalesce(array_length(p_ids, 1), 0); lucky uuid; l uuid[]; i int; s int := 0;
begin
  if n = 0 then return; end if;
  if n % 2 = 1 then
    select x into lucky from unnest(p_ids) x order by md5(p_salt || x::text) limit 1;
    slot := 0; a := lucky; b := null; return next; s := 1;
  end if;
  -- sorteggio: ordine casuale ma fisso per questo torneo
  select array_agg(x order by md5('sorteggio' || p_salt || x::text)) into l from unnest(p_ids) x where lucky is null or x <> lucky;
  for i in 1..(coalesce(array_length(l, 1), 0) / 2) loop
    slot := s; a := l[2 * i - 1]; b := l[2 * i]; return next; s := s + 1;
  end loop;
end $$;
do $$ begin raise notice 'ESITO tornei: primo turno sorteggiato, prossimo torneo %', (select id::text || ' alle ' || starts_at::text from tournaments where status = 'iscrizioni' order by starts_at limit 1); end $$;
