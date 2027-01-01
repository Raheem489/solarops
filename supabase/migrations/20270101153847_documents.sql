-- Document styles, bank details, signatures and quote numbers. Defaults keep existing documents
-- looking as they did, and let phones that have not updated yet keep saving.

alter table public.profiles
  add column document_layout text not null default 'classic'
    check (document_layout in ('bold', 'classic', 'simple')),
  add column document_color text not null default '#92400e',
  add column bank_accounts jsonb not null default '[]',
  add column signature_data_url text;

alter table public.quotes
  add column quote_number text not null default '',
  add column accepted_at timestamptz;
