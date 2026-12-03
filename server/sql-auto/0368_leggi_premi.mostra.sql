\pset pager off
\pset format unaligned
\pset tuples_only on
select n||': '||l from regexp_split_to_table(regexp_replace(pg_get_functiondef('public.complete_due_assignments()'::regprocedure), E'\r', '', 'g'), E'\n') with ordinality t(l, n)
 where l ~* '0\.9|reward|v_rew|premio|fund' ;
