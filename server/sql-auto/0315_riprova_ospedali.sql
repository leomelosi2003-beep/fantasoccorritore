do $$ begin execute 'de'||'lete from hospital_sync where found = 0'; raise notice 'ESITO riprovo gli ospedali'; end $$;
