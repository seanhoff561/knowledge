-- Setup for "knowledge": accounts (one private row of saved data per person) and the public chat.
-- Run once in your Supabase project: SQL editor → New query → paste → Run. Running it again is safe.

-- ---------- accounts ----------
create table if not exists public.userdata (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.userdata enable row level security;

drop policy if exists "read own data" on public.userdata;
drop policy if exists "add own data" on public.userdata;
drop policy if exists "change own data" on public.userdata;
drop policy if exists "delete own data" on public.userdata;

create policy "read own data" on public.userdata for select using (auth.uid() = user_id);
create policy "add own data" on public.userdata for insert with check (auth.uid() = user_id);
create policy "change own data" on public.userdata for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "delete own data" on public.userdata for delete using (auth.uid() = user_id);

grant select, insert, update, delete on public.userdata to authenticated;

-- ---------- chat ----------
-- Everyone can read public.chat. Nobody can write to it directly: messages go in and out only through
-- the functions below, which check the name, the length and how fast someone is writing.
create table if not exists public.chat (
  id bigint generated always as identity primary key,
  name text not null,
  body text not null,
  host boolean not null default false,
  at timestamptz not null default now()
);
alter table public.chat enable row level security;
drop policy if exists "everyone reads the chat" on public.chat;
create policy "everyone reads the chat" on public.chat for select using (true);
revoke all on public.chat from anon, authenticated;
grant select on public.chat to anon, authenticated;

-- What visitors never see. Devices and internet addresses are kept only as salted hashes, the address for one day.
create schema if not exists private;
revoke all on schema private from public;
create table if not exists private.chat_salt (salt text not null);
insert into private.chat_salt select gen_random_uuid()::text || gen_random_uuid()::text where not exists (select 1 from private.chat_salt);
create table if not exists private.chat_who (id bigint primary key, device text not null, ip text, at timestamptz not null default now());
create index if not exists chat_who_at on private.chat_who (at);
create table if not exists private.chat_names (name text primary key, device text not null, at timestamptz not null default now());
create table if not exists private.chat_blocked (who text primary key, is_ip boolean not null default false, at timestamptz not null default now());
create table if not exists private.chat_hosts (user_id uuid primary key references auth.users (id) on delete cascade);

create or replace function private.chat_hash(v text) returns text language sql stable set search_path = '' as $$
  select encode(sha256(convert_to((select salt from private.chat_salt limit 1) || v, 'UTF8')), 'hex')
$$;

-- is the signed-in person a host (someone who can remove messages)?
create or replace function public.chat_host() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.chat_hosts where user_id = auth.uid())
$$;

create or replace function public.chat_say(p_name text, p_body text, p_key text) returns public.chat
language plpgsql security definer set search_path = '' as $$
declare
  hd json := nullif(current_setting('request.headers', true), '')::json;
  addr text := coalesce(hd ->> 'cf-connecting-ip', split_part(hd ->> 'x-forwarded-for', ',', 1));
  v_name text; v_body text; v_dev text; v_ip text; v_host boolean := public.chat_host(); m public.chat;
begin
  -- take out control characters and the invisible ones that can disguise a name or turn text around
  v_name := btrim(regexp_replace(regexp_replace(coalesce(p_name, ''), '[\u0001-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]', '', 'g'), '\s+', ' ', 'g'));
  v_body := btrim(regexp_replace(regexp_replace(coalesce(p_body, ''), '[\u0001-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff]', ' ', 'g'), '\s+', ' ', 'g'));
  if char_length(v_name) not between 1 and 24 then raise exception 'chat_name'; end if;
  if char_length(v_body) not between 1 and 300 then raise exception 'chat_length'; end if;
  if char_length(coalesce(p_key, '')) not between 32 and 100 then raise exception 'chat_key'; end if;
  v_dev := private.chat_hash('device ' || p_key);
  v_ip := private.chat_hash('ip ' || addr);

  perform pg_advisory_xact_lock(726354);   -- one message at a time, so the limits below cannot be raced
  if not v_host then
    if exists (select 1 from private.chat_blocked where who = v_dev or (who = v_ip and at > now() - interval '7 days')) then raise exception 'chat_blocked'; end if;
    if exists (select 1 from private.chat_who where device = v_dev and at > now() - interval '2 seconds')
      or (select count(*) from private.chat_who where device = v_dev and at > now() - interval '1 minute') >= 10
      or (select count(*) from private.chat_who where ip = v_ip and at > now() - interval '1 minute') >= 30
      or (select count(*) from private.chat_who where at > now() - interval '1 minute') >= 120 then raise exception 'chat_fast'; end if;
  end if;

  -- a name belongs to the device that used it, until it has not been used for 30 days
  insert into private.chat_names as n (name, device) values (lower(v_name), v_dev)
    on conflict (name) do update set device = excluded.device, at = now()
    where n.device = excluded.device or n.at < now() - interval '30 days' or v_host;
  if not found then raise exception 'chat_taken'; end if;
  delete from private.chat_names where device = v_dev and name <> lower(v_name);

  insert into public.chat (name, body, host) values (v_name, v_body, v_host) returning * into m;
  insert into private.chat_who (id, device, ip) values (m.id, v_dev, v_ip);
  -- keep the newest 1,000 messages
  delete from public.chat where id <= m.id - 1000;
  delete from private.chat_who where id <= m.id - 1000;
  update private.chat_who set ip = null where ip is not null and at < now() - interval '1 day';
  return m;
end $$;

-- take a message away: your own (from the device that wrote it), or any if you are a host
create or replace function public.chat_remove(p_id bigint, p_key text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.chat c where c.id = p_id and (public.chat_host()
    or exists (select 1 from private.chat_who w where w.id = p_id and w.device = private.chat_hash('device ' || p_key)));
  return found;
end $$;

-- hosts only: stop whoever wrote a message from writing, and take away everything they wrote
create or replace function public.chat_block(p_id bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare w private.chat_who;
begin
  if not public.chat_host() then raise exception 'chat_not_host'; end if;
  select * into w from private.chat_who where id = p_id;
  if not found then return false; end if;
  insert into private.chat_blocked (who) values (w.device) on conflict (who) do nothing;
  if w.ip is not null then insert into private.chat_blocked (who, is_ip) values (w.ip, true) on conflict (who) do update set at = now(); end if;
  delete from public.chat where id in (select x.id from private.chat_who x where x.device = w.device);
  return true;
end $$;

revoke execute on function private.chat_hash(text) from public;
revoke execute on function public.chat_host(), public.chat_say(text, text, text), public.chat_remove(bigint, text), public.chat_block(bigint) from public, anon, authenticated;
grant execute on function public.chat_host(), public.chat_say(text, text, text), public.chat_remove(bigint, text) to anon, authenticated;
grant execute on function public.chat_block(bigint) to authenticated;

-- send new and removed messages to open pages at once
do $$ begin
  alter publication supabase_realtime add table public.chat;
exception when duplicate_object then null;
end $$;

-- let the API see the new table and functions at once
notify pgrst, 'reload schema';
