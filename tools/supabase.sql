-- Accounts for "knowledge": one private row of saved data per person.
-- Run once in your Supabase project: SQL editor → New query → paste → Run.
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
