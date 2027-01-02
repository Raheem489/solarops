-- Saved customers and a price list. Quotes and load audits keep their own copy of the client's
-- details; customer_id only links them, and stays null for records from older app versions.

create table public.customers (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  name text not null,
  phone text not null,
  address text not null
);

create table public.price_items (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  description text not null,
  labour boolean not null,
  unit_price numeric not null check (unit_price >= 0),
  currency text not null check (currency in ('USD', 'NGN'))
);

alter table public.load_audits add column customer_id uuid;
alter table public.quotes add column customer_id uuid;

do $$
declare
  name text;
begin
  foreach name in array array['customers', 'price_items'] loop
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
