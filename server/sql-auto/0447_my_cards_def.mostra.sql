-- 0447: definizione della vista my_cards
select pg_get_viewdef('public.my_cards'::regclass, true);
select indexdef from pg_indexes where tablename in ('card_inventory','assignment_crew') order by 1;
select relname, n_live_tup from pg_stat_user_tables where relname in ('card_inventory','assignment_crew','mission_assignments','volunteers');
