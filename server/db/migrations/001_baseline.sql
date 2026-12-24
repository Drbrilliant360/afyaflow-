-- AfyaFlow · Neon (Postgres) schema. Idempotent: safe to run more than once.
-- Identity (accounts) is kept apart from activity and care records, and every
-- clinic read/write is logged, as the proposal's privacy section requires.

create table if not exists accounts (
  id            text primary key,              -- prototype ids: 'asha', 'neema'
  display_name  text not null,
  lang          text not null default 'en' check (lang in ('en','sw')),
  role          text not null default 'member' check (role in ('member','clinician')),
  region        text,
  created_at    timestamptz not null default now()
);

create table if not exists consents (
  account_id     text primary key references accounts(id) on delete cascade,
  research       boolean not null default false,
  reminders      boolean not null default false,
  clinic_sharing boolean not null default false,
  updated_at     timestamptz not null default now()
);

create table if not exists today_sessions (
  account_id   text primary key references accounts(id) on delete cascade,
  routine_id   text not null,
  start_time   text not null,                  -- 24h HH:MM, East Africa Time
  minutes      int  not null check (minutes between 5 and 120),
  place        text not null,
  status       text not null default 'upnext',
  minutes_done int  not null default 0,
  feedback     text,
  check_in     text,
  assigned     boolean not null default false,
  updated_at   timestamptz not null default now()
);

create table if not exists session_logs (
  id           bigint generated always as identity primary key,
  account_id   text not null references accounts(id) on delete cascade,
  routine_id   text not null,
  minutes_done int  not null,
  partial      boolean not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists session_logs_account_idx on session_logs (account_id, created_at desc);

create table if not exists budgets (
  account_id text primary key references accounts(id) on delete cascade,
  amount     int  not null check (amount >= 0),  -- TZS, whole shillings
  people     int  not null default 1,
  meal       text not null default 'Dinner',
  period     text not null default 'Per meal'
);

create table if not exists pantry_items (
  account_id text not null references accounts(id) on delete cascade,
  name       text not null,
  primary key (account_id, name)
);

create table if not exists shopping_items (
  account_id text not null references accounts(id) on delete cascade,
  id         text not null,
  name       text not null,
  name_sw    text,
  qty        text not null default '',
  grp        text not null default 'Pantry',
  estimate   int,                               -- null = price unknown
  actual     int,                               -- private receipt value
  bought     boolean not null default false,
  have_it    boolean not null default false,
  position   int not null default 0,
  primary key (account_id, id)
);

create table if not exists activities (
  id         text primary key,
  account_id text not null references accounts(id) on delete cascade,
  title      text not null,
  title_sw   text,
  date       date not null,
  slot       text not null,
  time       text not null default '',
  kind       text not null,
  status     text not null default 'planned',
  locked     boolean not null default false,
  recurrence text not null default 'Once'
);
create index if not exists activities_account_date_idx on activities (account_id, date);

create table if not exists reminders (
  id         text primary key,
  account_id text not null references accounts(id) on delete cascade,
  kind       text not null,
  label      text not null,
  time       text not null,
  days       text[] not null default '{}',
  is_on      boolean not null default true
);

create table if not exists saved_items (
  account_id text not null references accounts(id) on delete cascade,
  item_id    text not null,
  primary key (account_id, item_id)
);

-- Clinician-owned. The member app only ever reads this.
create table if not exists recovery_plans (
  account_id   text primary key references accounts(id) on delete cascade,
  status       text not null default 'none',
  version      int  not null default 1,
  updated      date not null default current_date,
  next_review  date,
  restrictions text not null default '',
  exercises    jsonb not null default '[]',
  history      jsonb not null default '[]'
);

create table if not exists review_requests (
  id         text primary key,
  patient    text not null references accounts(id) on delete cascade,
  activity   text not null,
  changed    text not null,
  noticed    text not null default '',
  note       text not null default '',
  status     text not null default 'delivered' check (status in ('queued','delivered','failed','reviewed')),
  owner      text,
  decision   text,
  urgent     boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists access_log (
  id         bigint generated always as identity primary key,
  actor      text not null,
  subject    text not null,
  action     text not null,
  created_at timestamptz not null default now()
);
