-- 0375: registro degli errori del sito ("Application error"), per capire cosa si rompe sui telefoni dei giocatori
create table if not exists public.client_errors (id bigserial primary key, at timestamptz not null default now(), org_id uuid, page text, message text, stack text, agent text);
alter table public.client_errors enable row level security;
create or replace function public.log_client_error(p_page text, p_message text, p_stack text, p_agent text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from client_errors where at > now() - interval '1 minute') > 60 then return; end if;
  insert into client_errors (org_id, page, message, stack, agent) values (my_org_id(), left(p_page, 200), left(p_message, 500), left(p_stack, 2000), left(p_agent, 200));
end $$;
grant execute on function public.log_client_error(text, text, text, text) to anon, authenticated;
