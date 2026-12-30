-- Cloud copy of each installer's on-device records. One account owns its own rows.
-- Column names match types/models.ts.

create function public.apply_sync_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- An edit cannot come from the future, so a phone with a wrong clock cannot win forever.
  new.updated_at := least(new.updated_at, clock_timestamp());
  if tg_op = 'UPDATE' then
    -- Last edit wins: skip a late upload of an older edit.
    if new.updated_at < old.updated_at then
      return null;
    end if;
    new.user_id := old.user_id;
  end if;
  -- Devices ask for rows changed since their last sync, by server time.
  new.server_updated_at := clock_timestamp();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  company_name text not null,
  logo_url text,
  phone text not null,
  business_address text not null,
  license_number text,
  usd_to_ngn_rate numeric not null,
  rate_updated_at timestamptz not null,
  fx_buffer_percentage numeric not null,
  quote_validity_hours integer not null,
  default_payment_milestones text not null
);

-- Only appliances the installer added; the built-in library ships with the app.
create table public.appliances (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  name text not null,
  category text not null,
  running_watts numeric not null,
  surge_watts numeric not null,
  default_day_hours numeric not null,
  default_night_hours numeric not null,
  is_custom boolean not null
);

create table public.load_audits (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  client_name text not null,
  client_phone text not null,
  site_address text not null,
  region text not null,
  battery_chemistry text not null,
  autonomy_hours numeric not null,
  items jsonb not null,
  sizing jsonb not null
);

create table public.quotes (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  -- No foreign keys between synced tables: a device may upload records in any order.
  audit_id uuid not null,
  status text not null check (status in ('draft', 'sent', 'accepted')),
  client_name text not null,
  client_phone text not null,
  loads jsonb not null,
  autonomy_hours numeric not null,
  items jsonb not null,
  usd_to_ngn_rate numeric not null,
  fx_buffer_percentage numeric not null,
  bos_percentage numeric not null,
  total_ngn numeric not null,
  weekly_fuel_spend_ngn numeric not null,
  grid_hours_per_day numeric not null,
  payment_milestones text not null,
  sent_at timestamptz,
  valid_until timestamptz
);

create table public.handovers (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  quote_id uuid not null,
  client_name text not null,
  client_phone text not null,
  site_address text not null,
  equipment jsonb not null,
  approved_loads jsonb not null,
  workmanship_warranty_months integer not null,
  signed_terms jsonb,
  signature_data_url text,
  signed_by text,
  signed_at timestamptz
);

-- The image itself is in the site-photos bucket at <user_id>/<photo id>.jpg.
create table public.photos (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  handover_id uuid not null,
  kind text not null check (kind in ('db_box', 'inverter', 'roof_array'))
);

do $$
declare
  name text;
begin
  foreach name in array array[
    'profiles', 'appliances', 'load_audits', 'quotes', 'handovers', 'photos'
  ] loop
    execute format(
      'create trigger apply_sync_rules before insert or update on public.%I
         for each row execute function public.apply_sync_rules()', name);
    execute format(
      'create index on public.%I (user_id, server_updated_at, id)', name);
    execute format('alter table public.%I enable row level security', name);
    execute format(
      'create policy "Owners only" on public.%I for all to authenticated
         using (user_id = (select auth.uid()))
         with check (user_id = (select auth.uid()))', name);
    execute format('revoke all on public.%I from anon, authenticated', name);
    -- No delete: deletions are synced as deleted_at.
    execute format('grant select, insert, update on public.%I to authenticated', name);
  end loop;
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-photos', 'site-photos', false, 300000, array['image/jpeg']);

create policy "Owners only" on storage.objects for all to authenticated
  using (
    bucket_id = 'site-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'site-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
