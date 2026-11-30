select to_char(date_trunc('hour', created_at), 'DD HH24') ora, count(*) nati from missions where created_at > now() - interval '30 hours' and category <> 'mare' group by 1 order by 1;
select count(*) aperti_ora from missions where status = 'aperta' and expires_at > now() and category <> 'mare';
