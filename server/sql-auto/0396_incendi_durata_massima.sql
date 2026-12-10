-- 0396: l'incendio di Aversa (Napoli) bruciava dal 1° dicembre: nessun mezzo AIB ci andava, era "fuori controllo" e si allungava
--       di 20 minuti alla volta senza fine. E finché c'era lui non ne nasceva nessun altro in Italia.
--       Ora un incendio si allunga al massimo fino a 12 ore dalla nascita; dopo, se nessuno lo spegne, si esaurisce da solo.
do $$
declare src text; new_src text; n int;
begin
  src := replace(pg_get_functiondef('public.spread_wildfires()'::regprocedure), E'\r\n', E'\n');
  new_src := replace(src, '    if new_int >= 100 and f.event_ends_at < now() + interval ''30 minutes'' then',
'    -- (0396) dopo 12 ore l''incendio si esaurisce da solo, anche se nessuno lo spegne
    if (select created_at from missions where id = f.mission_id) < now() - interval ''12 hours'' then
      update missions set status = ''conclusa'', event_ends_at = now(), expires_at = now() where id = f.mission_id;
      update mission_assignments a set completes_at = least(a.completes_at, now())
       where a.mission_id = f.mission_id and a.status in (''in_viaggio'',''sul_posto'');
      continue;
    end if;
    if new_int >= 100 and f.event_ends_at < now() + interval ''30 minutes'' then');
  if new_src = src then raise exception 'ESITO patch non applicata'; end if;
  execute new_src;
  perform spread_wildfires();
  select count(*) into n from missions m join wildfires w on w.mission_id = m.id where m.status in ('aperta','completa','in_corso');
  raise notice 'ESITO incendi ancora accesi: %', n;
end $$;
