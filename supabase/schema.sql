-- Nexus Speak Supabase Database Schema
-- Run this script once in your Supabase Dashboard -> SQL Editor

-- 1. User Profiles & Preferences
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text not null,
  full_name text not null default 'Nexus User',
  source_language text not null default 'ta-IN',
  target_language text not null default 'en-IN',
  default_tone text not null default 'professional',
  history_enabled boolean not null default true,
  theme text not null default 'dark',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. User Subscriptions & Daily Credits
create table if not exists public.subscriptions (
  user_id uuid references auth.users on delete cascade primary key,
  plan text not null default 'free',
  units_remaining integer not null default 50,
  total_units integer not null default 50,
  billing_period text not null default 'monthly',
  reset_date text not null default '1 Jan 2027',
  updated_at timestamptz not null default now()
);

-- 3. Saved Voice Transcriptions & Translations
create table if not exists public.transcriptions (
  id text primary key,
  user_id uuid references auth.users on delete cascade not null,
  mode text not null,
  source_language text not null,
  target_language text,
  transcript text not null,
  output text not null,
  tone text,
  audio_seconds integer not null default 0,
  is_favourite boolean not null default false,
  title text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_transcriptions_user_created
  on public.transcriptions (user_id, created_at desc);

-- Enable Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.transcriptions enable row level security;

-- Strict Per-User Policies
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "Users can upsert own profile" on public.profiles;
create policy "Users can upsert own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Users can view own subscription" on public.subscriptions;
create policy "Users can view own subscription" on public.subscriptions
  for select using (auth.uid() = user_id);

drop policy if exists "Users can upsert own subscription" on public.subscriptions;
create policy "Users can upsert own subscription" on public.subscriptions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users can manage own transcriptions" on public.transcriptions;
create policy "Users can manage own transcriptions" on public.transcriptions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Auto-create profile & subscription row on new signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email, 'User'), '@', 1))
  )
  on conflict (id) do nothing;

  insert into public.subscriptions (user_id, plan, units_remaining, total_units)
  values (new.id, 'free', 50, 50)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
