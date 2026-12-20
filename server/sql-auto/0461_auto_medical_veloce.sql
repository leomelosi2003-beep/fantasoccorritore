-- 0461: motore lento (giri da 5-10 minuti, sedi ferme per tutti): auto_medical impiegava 30-66 s per associazione (Croce Rosa, BOB,
--       Valtriano, Croce Verde) perché calcolava island_of() (isola o terraferma, calcolo geografico pesante) per OGNI mezzo libero e per
--       ogni automedica in attesa. Ora l'isola delle sedi in automatico si calcola una volta per associazione; per i servizi in terraferma
--       basta guardare se la sede è in terraferma. In più ogni associazione ha al massimo 10 s per giro (al giro dopo riprende).
do $do$
declare src text; nsrc text;
begin
  src := replace(pg_get_functiondef('public.auto_medical(uuid)'::regprocedure), E'\r\n', E'\n');
  nsrc := src;
  nsrc := replace(nsrc, 'declare o record; x record; v record; m record; crew uuid[]; a mission_assignments; n int := 0; amb_free int;',
    'declare o record; x record; v record; m record; crew uuid[]; a mission_assignments; n int := 0; amb_free int; t_org timestamptz; ml_bases uuid[]; m_isl text; v_isl text;');
  -- all'inizio di ogni associazione: orologio e sedi in terraferma
  nsrc := replace(nsrc, $q$    continue when not pg_try_advisory_xact_lock(hashtext('auto_dispatch'), hashtext(o.id::text));
$q$, $q$    continue when not pg_try_advisory_xact_lock(hashtext('auto_dispatch'), hashtext(o.id::text));
    t_org := clock_timestamp();
    select coalesce(array_agg(b.id), '{}') into ml_bases from bases b where b.id = any(o.auto_base_ids) and island_of(b.location) is null;
$q$);
  -- parte 1: isola del servizio una volta sola, mezzi in terraferma senza ricalcolo
  nsrc := replace(nsrc, $q$      if x.port_id is not null then m.location := (select location from ports where id = x.port_id); end if;
$q$, $q$      if x.port_id is not null then m.location := (select location from ports where id = x.port_id); end if;
      exit when clock_timestamp() - t_org > interval '10 seconds';
      m_isl := island_of(m.location);
$q$);
  nsrc := replace(nsrc, 'and st_dwithin(b.location, m.location, 20000) and island_of(b.location) is not distinct from island_of(m.location)',
    'and st_dwithin(b.location, m.location, 20000) and (case when m_isl is null then vv.base_id = any(ml_bases) else island_of(b.location) is not distinct from m_isl end)');
  -- parte 2: isola dell'automedica una volta sola
  nsrc := replace(nsrc, 'and st_dwithin(v.bloc, mm.location, 20000) and island_of(v.bloc) is not distinct from island_of(mm.location)',
    'and st_dwithin(v.bloc, mm.location, 20000) and island_of(mm.location) is not distinct from v_isl');
  nsrc := replace(nsrc, $q$      exit when amb_free <= 0;
      select mm.* into m from missions mm
       where mm.code::text = any(o.auto_codes)$q$, $q$      exit when amb_free <= 0;
      exit when clock_timestamp() - t_org > interval '10 seconds';
      v_isl := case when v.base_id = any(ml_bases) then null else island_of(v.bloc) end;
      select mm.* into m from missions mm
       where mm.code::text = any(o.auto_codes)$q$);
  if position('t_org := clock_timestamp()' in nsrc) = 0 or position('m_isl := island_of' in nsrc) = 0
     or position('vv.base_id = any(ml_bases)' in nsrc) = 0 or position('v_isl := case' in nsrc) = 0
     or position('is not distinct from v_isl' in nsrc) = 0 then
    raise exception 'ESITO patch non applicata del tutto';
  end if;
  execute nsrc;
  raise notice 'ESITO auto_medical più veloce';
end $do$;
