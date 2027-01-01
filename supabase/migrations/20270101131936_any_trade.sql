-- Quotes and handovers for any trade. Existing records, and phones that have not updated yet, are
-- all solar, so the defaults describe solar work.

alter table public.profiles
  add column trades jsonb not null default '["solar"]';

alter table public.quotes
  alter column audit_id drop not null,
  add column job_type text not null default 'solar' check (job_type in ('solar', 'general')),
  add column job_description text not null default '',
  add column site_address text not null default '';

alter table public.handovers
  add column job_type text not null default 'solar' check (job_type in ('solar', 'general')),
  add column job_description text not null default '';

alter table public.photos
  drop constraint photos_kind_check,
  add constraint photos_kind_check
    check (kind in ('db_box', 'inverter', 'roof_array', 'before', 'after'));
