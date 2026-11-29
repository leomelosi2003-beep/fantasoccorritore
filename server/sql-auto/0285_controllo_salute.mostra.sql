select 'tick' k, max(start_time)::text v, count(*) filter (where status<>'succeeded')::text errori from cron.job_run_details where start_time > now()-interval '15 minutes'
union all select 'online_2min', count(*)::text, '' from organizations where last_seen_at > now()-interval '2 minutes'
union all select 'ultimo_heartbeat', max(last_seen_at)::text, '' from organizations
union all select 'adesso', now()::text, '';
