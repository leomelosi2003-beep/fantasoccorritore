-- 0455: il sito legge al massimo 1000 righe per volta: chi ha più di 1000 volontari ne vedeva solo una parte.
--       my_cards_all() restituisce tutte le carte (non scadute) in un solo pacchetto.
create or replace function public.my_cards_all(p_with_expired boolean default false) returns jsonb
language sql stable security invoker set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(c) order by c.acquired_at desc), '[]'::jsonb) from my_cards c where p_with_expired or c.state::text <> 'scaduta'
$$;
grant execute on function public.my_cards_all(boolean) to authenticated;
