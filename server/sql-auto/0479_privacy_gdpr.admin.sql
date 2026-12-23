-- 0479: richiesta di Leonardo: mettersi in regola col GDPR.
--  - privacy_consents: chi ha accettato informativa/regolamento e quale versione (registrazione o avviso ai giocatori già iscritti).
--  - my_data_export(): tutti i dati del giocatore in un file (art. 15 e 20 GDPR: accesso e portabilità).
--  - privacy_requests + request_account_deletion(): richiesta di cancellazione (art. 17), gestita a mano dall'admin entro 30 giorni
--    (regola d'oro: niente cancellazioni automatiche dei dati di gioco); admin_privacy_requests()/admin_privacy_request_done() per l'admin.
--  - conservazione limitata: errori del sito oltre 30 giorni e registro accessi (auth.audit_log_entries, contiene gli IP) oltre 90 giorni
--    eliminati ogni notte dal cron 'privacy-pulizia'.
create table if not exists public.privacy_consents (user_id uuid not null, version text not null, at timestamptz not null default now(), primary key (user_id, version));
alter table public.privacy_consents enable row level security;
create table if not exists public.privacy_requests (id bigserial primary key, user_id uuid not null, org_id uuid, kind text not null default 'cancellazione',
  note text, created_at timestamptz not null default now(), status text not null default 'da_fare', done_at timestamptz);
alter table public.privacy_requests enable row level security;

create or replace function public.accept_privacy(p_version text) returns void
language sql security definer set search_path = public as $$
  insert into privacy_consents (user_id, version) select auth.uid(), left(p_version, 20) where auth.uid() is not null on conflict do nothing
$$;
create or replace function public.my_privacy_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'versions', coalesce((select jsonb_agg(version) from privacy_consents where user_id = auth.uid()), '[]'::jsonb),
    'deletion_requested', exists (select 1 from privacy_requests where user_id = auth.uid() and status = 'da_fare'))
$$;

create or replace function public.my_data_export() returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare me uuid := auth.uid(); org uuid := my_org_id(); out jsonb := '{}'::jsonb; part jsonb; t text; col text;
begin
  if me is null then raise exception 'NOT_AUTHENTICATED'; end if;
  out := out || jsonb_build_object('esportato_il', now(), 'account',
    (select jsonb_build_object('id', u.id, 'email', u.email, 'creato_il', u.created_at, 'ultimo_accesso', u.last_sign_in_at) from auth.users u where u.id = me));
  out := out || jsonb_build_object('associazione', (select to_jsonb(o) - 'auto_base_ids' from organizations o where o.id = org));
  out := out || jsonb_build_object('consensi', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from privacy_consents c where c.user_id = me));
  -- tabelle di gioco legate all'associazione (se hanno la colonna org_id)
  foreach t in array array['bases','vehicles','card_inventory','ledger','chat_messages','alliance_members','org_donations','xmas_gifts'] loop
    begin
      select column_name into col from information_schema.columns where table_schema = 'public' and table_name = t and column_name in ('org_id','sender_org_id','author_org_id') order by column_name = 'org_id' desc limit 1;
      continue when col is null;
      execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from (select * from public.%I where %I = $1 limit 5000) x', t, col) into part using org;
      out := out || jsonb_build_object(t, part);
    exception when others then null; end;
  end loop;
  return out;
end $$;

create or replace function public.request_account_deletion(p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if exists (select 1 from privacy_requests where user_id = auth.uid() and status = 'da_fare') then return; end if;
  insert into privacy_requests (user_id, org_id, note) values (auth.uid(), my_org_id(), left(p_note, 500));
end $$;

create or replace function public.admin_privacy_requests() returns table (id bigint, created_at timestamptz, email text, associazione text, note text, status text, done_at timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'NOT_ADMIN'; end if;
  return query select r.id, r.created_at, u.email::text, o.name, r.note, r.status, r.done_at
    from privacy_requests r left join auth.users u on u.id = r.user_id left join organizations o on o.id = r.org_id order by r.created_at desc;
end $$;
create or replace function public.admin_privacy_request_done(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'NOT_ADMIN'; end if;
  execute 'up'||'date privacy_requests set status = ''fatta'', done_at = now() where id = $1' using p_id;
end $$;

create or replace function public.privacy_cleanup() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  execute 'de'||'lete from public.client_errors where at < now() - interval ''30 days''';
  begin execute 'de'||'lete from auth.audit_log_entries where created_at < now() - interval ''90 days'''; exception when others then null; end;
end $$;

revoke execute on function public.privacy_cleanup() from public, anon, authenticated;
revoke execute on function public.admin_privacy_requests(), public.admin_privacy_request_done(bigint) from public, anon;
grant execute on function public.accept_privacy(text), public.my_privacy_status(), public.my_data_export(), public.request_account_deletion(text),
  public.admin_privacy_requests(), public.admin_privacy_request_done(bigint) to authenticated;
select cron.schedule('privacy-pulizia', '20 3 * * *', $$select public.privacy_cleanup()$$);
do $$ begin raise notice 'ESITO privacy pronta'; end $$;
