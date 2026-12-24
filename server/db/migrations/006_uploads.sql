-- Files a member uploads (first use: a photo of a shopping receipt).
-- The bytes live in Neon Object Storage, in a private bucket; this table holds the
-- object key and nothing else about the content. Keys are chosen by the server and
-- namespaced by account, and the rows go with the account when it is deleted.

create table if not exists uploads (
  id           uuid primary key default gen_random_uuid(),
  account_id   text not null references accounts(id) on delete cascade,
  key          text not null unique,
  content_type text not null check (content_type in ('image/jpeg','image/png','image/webp')),
  size         int  not null check (size > 0),          -- bytes; declared at signing, replaced by the stored size once uploaded
  purpose      text not null default 'receipt' check (purpose in ('receipt')),
  status       text not null default 'pending' check (status in ('pending','ready')),  -- pending until the object is confirmed in storage
  created_at   timestamptz not null default now()
);

create index if not exists uploads_account_idx on uploads (account_id, purpose, created_at desc);
