-- 0482: associazione "Croce Rossa Italiana": colonne con logo/stemma e nomi di sedi e mezzi (nessun dato personale)
select column_name from information_schema.columns where table_schema = 'public' and table_name = 'organizations'
  and (column_name ~* 'logo|stemma|emblem|crest|avatar|image|photo|type|color|colour|motto|descr|bio|livery' ) order by 1;
select (to_jsonb(o) - 'auto_base_ids' - 'owner_id' - 'user_id') from organizations o where o.name = 'Croce Rossa Italiana';
select name from bases where org_id = (select id from organizations where name = 'Croce Rossa Italiana') limit 20;
select call_sign from vehicles where org_id = (select id from organizations where name = 'Croce Rossa Italiana') limit 20;
