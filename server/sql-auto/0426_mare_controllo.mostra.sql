-- 0426: perché non ci sono servizi in mare
select * from tick_state where task in ('sea','missions');
select status, count(*), max(created_at) ultimo from missions where category = 'mare' and created_at > now() - interval '3 days' group by status;
select count(*) aperti_ora from missions where category = 'mare' and status = 'aperta' and expires_at > now();
select count(*) barche from vehicles v join vehicle_models vm on vm.id = v.model_id where vm.boat;
select count(*) porti, (select count(*) from sea_spots) punti_mare from ports;
select * from tick_log order by at desc limit 10;
do $$ declare n int; begin
  begin n := generate_sea_missions(); raise notice 'ESITO prova generate_sea_missions: % creati', n;
  exception when others then raise notice 'ESITO errore generate_sea_missions: %', sqlerrm; end;
  raise exception 'annulla la prova';
exception when others then raise notice 'ESITO fine prova (%)', sqlerrm; end $$;
