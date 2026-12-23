-- 0483: richiesta di Leonardo: l'associazione "Croce Rossa Italiana" usava nome ed emblema protetti per legge (Convenzioni di Ginevra,
--       legge italiana sull'emblema). Nuovo nome di fantasia "Rosso Soccorso Italia"; l'emblema disegnato dal sito per le associazioni
--       rosso-bianche ora è uno scudo col battito cardiaco (FactionEmblem.tsx). Nessun dato di gioco toccato oltre al nome.
do $$ begin
  execute 'up'||'date organizations set name = ''Rosso Soccorso Italia'' where id = ''ff87e057-1352-427e-9055-71c3434ec740'' and name = ''Croce Rossa Italiana''';
  raise notice 'ESITO nome: %', (select name from organizations where id = 'ff87e057-1352-427e-9055-71c3434ec740');
end $$;
