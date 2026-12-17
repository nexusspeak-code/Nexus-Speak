-- Nexus Speak Supabase SaaS Database Schema & Strict RLS
-- Run this script in your Supabase Dashboard -> SQL Editor (safe to re-run)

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

-- 2. User Subscriptions & Daily Credits (Server-Managed SaaS Entitlements)
create table if not exists public.subscriptions (
  user_id uuid references auth.users on delete cascade primary key,
  plan text not null default 'free',
  units_remaining integer not null default 25,
  total_units integer not null default 25,
  billing_period text not null default 'monthly',
  reset_date text not null default 'Daily 12:00 AM IST',
  status text not null default 'active',
  expires_at timestamptz,
  provider text not null default 'free',
  last_order_id text,
  last_daily_reset date not null default (now() at time zone 'Asia/Kolkata')::date,
  updated_at timestamptz not null default now()
);

-- Upgrade existing subscriptions table safely if already created
alter table public.subscriptions add column if not exists status text not null default 'active';
alter table public.subscriptions add column if not exists expires_at timestamptz;
alter table public.subscriptions add column if not exists provider text not null default 'free';
alter table public.subscriptions add column if not exists last_order_id text;
alter table public.subscriptions add column if not exists last_daily_reset date not null default (now() at time zone 'Asia/Kolkata')::date;

-- 3. Cashfree / SaaS Payment Orders Ledger
create table if not exists public.payment_orders (
  order_id text primary key,
  user_id uuid references auth.users on delete cascade not null,
  plan text not null check (plan in ('pro', 'premium')),
  billing_period text not null check (billing_period in ('monthly', 'yearly')),
  amount_inr numeric(10, 2) not null,
  currency text not null default 'INR',
  payment_session_id text,
  cf_payment_id text,
  status text not null default 'CREATED',
  raw_event jsonb,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create index if not exists idx_payment_orders_user_created
  on public.payment_orders (user_id, created_at desc);

-- 4. Saved Voice Transcriptions & Translations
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

-- 5. Enable Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payment_orders enable row level security;
alter table public.transcriptions enable row level security;

-- 6. Strict Per-User Policies
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "Users can upsert own profile" on public.profiles;
create policy "Users can upsert own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

-- CRITICAL SAAS LOCK: Users can ONLY READ their own subscription.
-- Direct client-side INSERT/UPDATE/DELETE is blocked; upgrades happen ONLY via
-- verified Cashfree Webhook / Server API using SUPABASE_SERVICE_ROLE_KEY.
drop policy if exists "Users can view own subscription" on public.subscriptions;
create policy "Users can view own subscription" on public.subscriptions
  for select using (auth.uid() = user_id);

drop policy if exists "Users can upsert own subscription" on public.subscriptions;

-- Users can ONLY READ their own payment orders (writes restricted to service_role)
drop policy if exists "Users can view own payment orders" on public.payment_orders;
create policy "Users can view own payment orders" on public.payment_orders
  for select using (auth.uid() = user_id);

drop policy if exists "Users can manage own transcriptions" on public.transcriptions;
create policy "Users can manage own transcriptions" on public.transcriptions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Explicit PostgreSQL Table Grants (required for Supabase Data API & service_role / sb_secret_ keys)
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on table public.profiles to authenticated, service_role;
grant select on table public.subscriptions to authenticated;
grant select, insert, update, delete on table public.subscriptions to service_role;
grant select on table public.payment_orders to authenticated;
grant select, insert, update, delete on table public.payment_orders to service_role;
grant select, insert, update, delete on table public.transcriptions to authenticated, service_role;

-- 7. Auto-create profile & subscription row on new signup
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

  insert into public.subscriptions (user_id, plan, units_remaining, total_units, status, provider)
  values (new.id, 'free', 25, 25, 'active', 'free')
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 8. Authoritative Server-Side Daily Reset & Expiry Check RPC
create or replace function public.refresh_subscription_status()
returns public.subscriptions
language plpgsql
security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  today_ist date := (now() at time zone 'Asia/Kolkata')::date;
  sub_row public.subscriptions;
begin
  if uid is null then
    raise exception 'Authentication required';
  end if;

  insert into public.subscriptions (user_id, plan, units_remaining, total_units, status, provider, last_daily_reset)
  values (uid, 'free', 25, 25, 'active', 'free', today_ist)
  on conflict (user_id) do nothing;

  select * into sub_row from public.subscriptions where user_id = uid for update;

  if sub_row.status = 'suspended' then
    return sub_row;
  end if;

  -- Downgrade expired paid subscription automatically
  if sub_row.plan in ('pro', 'premium') and sub_row.expires_at is not null and sub_row.expires_at < now() then
    update public.subscriptions
    set plan = 'free',
        total_units = 15,
        units_remaining = 15,
        status = 'expired',
        provider = 'free',
        reset_date = 'Daily 12:00 AM IST',
        last_daily_reset = today_ist,
        updated_at = now()
    where user_id = uid
    returning * into sub_row;
    return sub_row;
  end if;

  -- Daily credit reset at 12:00 AM IST (Day-1 keeps 25 welcome bonus; Day-2+ Free resets to 15/day)
  if sub_row.last_daily_reset < today_ist then
    update public.subscriptions
    set total_units = case when sub_row.plan = 'free' then 15 else sub_row.total_units end,
        units_remaining = case when sub_row.plan = 'free' then 15 else sub_row.total_units end,
        last_daily_reset = today_ist,
        updated_at = now()
    where user_id = uid
    returning * into sub_row;
  end if;

  return sub_row;
end;
$$;

-- 9. Authoritative Server-Side Credit Deduction RPC
create or replace function public.consume_credit_unit()
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  sub_row public.subscriptions;
begin
  sub_row := public.refresh_subscription_status();

  if sub_row.status = 'suspended' then
    return jsonb_build_object(
      'allowed', false,
      'status', 'suspended',
      'plan', sub_row.plan,
      'units_remaining', 0,
      'total_units', sub_row.total_units,
      'billing_period', sub_row.billing_period,
      'reset_date', sub_row.reset_date,
      'expires_at', sub_row.expires_at
    );
  end if;

  if sub_row.plan = 'premium' then
    return jsonb_build_object(
      'allowed', true,
      'plan', sub_row.plan,
      'units_remaining', sub_row.units_remaining,
      'total_units', sub_row.total_units,
      'billing_period', sub_row.billing_period,
      'reset_date', sub_row.reset_date,
      'expires_at', sub_row.expires_at
    );
  end if;

  if sub_row.units_remaining <= 0 then
    return jsonb_build_object(
      'allowed', false,
      'plan', sub_row.plan,
      'units_remaining', 0,
      'total_units', sub_row.total_units,
      'billing_period', sub_row.billing_period,
      'reset_date', sub_row.reset_date,
      'expires_at', sub_row.expires_at
    );
  end if;

  update public.subscriptions
  set units_remaining = units_remaining - 1,
      updated_at = now()
  where user_id = sub_row.user_id
  returning * into sub_row;

  return jsonb_build_object(
    'allowed', true,
    'plan', sub_row.plan,
    'units_remaining', sub_row.units_remaining,
    'total_units', sub_row.total_units,
    'billing_period', sub_row.billing_period,
    'reset_date', sub_row.reset_date,
    'expires_at', sub_row.expires_at
  );
end;
$$;

revoke all on function public.refresh_subscription_status() from public;
grant execute on function public.refresh_subscription_status() to authenticated;

revoke all on function public.consume_credit_unit() from public;
grant execute on function public.consume_credit_unit() to authenticated;

-- 10. Admin Activity / Audit Log (Service-Role Only)
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_email text not null,
  action text not null,
  target_user_id uuid,
  target_email text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.admin_audit_logs enable row level security;

-- 11. Global App Settings (e.g., Maintenance Mode)
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_by text,
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;

drop policy if exists "Anyone can read app settings" on public.app_settings;
create policy "Anyone can read app settings"
  on public.app_settings for select
  to anon, authenticated
  using (true);

insert into public.app_settings (key, value, updated_by)
values (
  'maintenance_mode',
  '{"enabled": false, "message": "Server upgrade in progress. We will be back shortly."}'::jsonb,
  'system'
)
on conflict (key) do nothing;

grant select on table public.app_settings to anon, authenticated;
grant select, insert, update, delete on table public.app_settings to service_role;
grant select, insert, update, delete on table public.admin_audit_logs to service_role;
