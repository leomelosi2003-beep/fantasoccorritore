-- 0348: Barcellona (BOB.EMERGENCY) ha solo M-Sprinterix XL, passi lunghi che fanno solo trasferimenti; ma vicino a Barcellona
--       non c'erano ospedali di destinazione per i trasferimenti -> mezzi sempre fermi.
--       1) gli ospedali esteri diventano anche destinazione dei trasferimenti (così nascono trasferimenti tra ospedali di Barcellona)
--       2) i passi lunghi di quella sede fanno anche le emergenze (come "Uso del mezzo: emergenze" nel garage)
do $$ declare n1 int; n2 int; begin
  execute 'up'||'date hospitals set transfer_dest = true where region = ''Estero'' and not transfer_dest';
  get diagnostics n1 = row_count;
  execute 'up'||'date vehicles set long_emergency = true where base_id = ''2f453c1b-51c6-4148-bbb8-e90db3742fd9'' and not long_emergency';
  get diagnostics n2 = row_count;
  raise notice 'ESITO ospedali esteri destinazione: %, passi lunghi di Barcellona anche in emergenza: %', n1, n2;
  raise notice 'ESITO sedi con SOLO passi lunghi (fermi se non ci sono trasferimenti): %', (
    select string_agg(o.name || ' / ' || b.name, ' | ') from bases b join organizations o on o.id = b.org_id
     where exists (select 1 from vehicles v where v.base_id = b.id)
       and not exists (select 1 from vehicles v join vehicle_models vm on vm.id = v.model_id where v.base_id = b.id
                        and not (coalesce(vm.transfer_only, false) and not v.long_emergency and not v.use_both)));
end $$;
