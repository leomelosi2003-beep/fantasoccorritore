select left(m.title, 60) titolo, m.status, m.created_at::text creata, m.event_ends_at::text fine, p.orig_end::text fine_prevista, p.injured feriti, floor(p.transported) trasportati,
  (select count(*) from mission_assignments a where a.mission_id = m.id and a.status not in ('annullata','conclusa')) mezzi_sul_posto
  from maxi_patients p join missions m on m.id = p.mission_id order by m.created_at desc;
select jobname, schedule, active from cron.job where jobname = 'maxi-patients';
