-- 0369: guadagnare è più difficile: tutti i premi dei servizi -70% (fattore 0,90 → 0,27), elisoccorso compreso.
do $$
declare src text; new_src text;
begin
  src := replace(pg_get_functiondef('public.complete_due_assignments()'::regprocedure), E'\r\n', E'\n');
  new_src := replace(src, '    reward := round(reward * 0.90);', '    reward := round(reward * 0.27);  -- (0369) premi -70%');
  new_src := replace(new_src, '      reward := m.reward_funds;', '      reward := round(m.reward_funds * 0.30);  -- (0369) premi -70%');
  if position('(0369) premi -70%' in new_src) = 0 or (length(new_src) - length(replace(new_src, '(0369)', ''))) / 6 <> 2 then
    raise exception 'ESITO patch non applicata'; end if;
  execute new_src;
  raise notice 'ESITO premi dei servizi: -70%%';
end $$;
