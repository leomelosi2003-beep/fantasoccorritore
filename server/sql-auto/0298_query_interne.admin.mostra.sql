\pset pager off
\pset format unaligned
select left(regexp_replace(query, '\s+', ' ', 'g'), 300) q, calls, round(mean_exec_time::numeric, 1) ms, round(total_exec_time/1000) tot_s, rows
  from pg_stat_statements where toplevel = false order by total_exec_time desc limit 20;
