-- 0476: fasi del motore negli ultimi 15 minuti
select split_part(task, ' ', 1) fase, count(*) volte, round(avg(ms)) media_ms, max(ms) max_ms from tick_log where at > now() - interval '15 minutes' group by 1 order by 3 desc;
select pg_get_functiondef(p.oid) from pg_proc p where p.proname = 'run_tick_task' and p.pronamespace = 'public'::regnamespace;
