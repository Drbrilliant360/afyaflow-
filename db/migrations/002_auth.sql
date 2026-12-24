-- Authentication: verified contacts, one-time codes and sessions.
-- Contact details live in account_contacts only, apart from activity and care records.

alter table accounts add column if not exists is_demo boolean not null default false;

-- Accounts created by the first prototype seed are the fictional demo records.
update accounts set is_demo = true where id in ('asha', 'neema') and is_demo = false;

create table if not exists account_contacts (
  account_id  text primary key references accounts(id) on delete cascade,
  kind        text not null check (kind in ('phone','email')),
  contact     text not null unique,            -- normalised: E.164 phone or lower-case email
  verified_at timestamptz not null default now()
);

-- A code row never holds the contact or the code, only keyed hashes of them.
create table if not exists auth_codes (
  id           bigint generated always as identity primary key,
  contact_hash text not null,
  code_hash    text not null,
  attempts     int  not null default 0,
  expires_at   timestamptz not null,
  consumed_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists auth_codes_contact_idx on auth_codes (contact_hash, created_at desc);

-- Only the SHA-256 of the session token is stored.
create table if not exists sessions (
  id         bigint generated always as identity primary key,
  token_hash text not null unique,
  account_id text not null references accounts(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index if not exists sessions_account_idx on sessions (account_id);
