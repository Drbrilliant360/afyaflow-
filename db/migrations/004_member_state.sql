-- Member state that used to live only in the browser.

create table if not exists preferences (
  account_id     text primary key references accounts(id) on delete cascade,
  reduced_motion boolean not null default false,
  captions       boolean not null default true,
  low_data       boolean not null default false,
  guidance       text not null default 'video' check (guidance in ('video','illustrated')),
  notifications  text not null default 'default' check (notifications in ('default','granted','denied')),
  quiet_from     text not null default '21:00',
  quiet_to       text not null default '06:00',
  updated_at     timestamptz not null default now()
);

-- Onboarding answers include safety questions: kept apart from identity.
create table if not exists onboarding (
  account_id text primary key references accounts(id) on delete cascade,
  onboarded  boolean not null default false,
  step       int not null default 1 check (step between 1 and 20),
  answers    jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists progress_state (
  account_id    text primary key references accounts(id) on delete cascade,
  note          text not null default '',
  streak_weeks  int not null default 0 check (streak_weeks >= 0),
  streak_paused boolean not null default false,
  week          text[] not null default '{}',
  updated_at    timestamptz not null default now()
);

create table if not exists meal_plans (
  account_id    text primary key references accounts(id) on delete cascade,
  recipe_id     text not null,
  receipt_total int check (receipt_total >= 0),   -- private; TZS
  updated_at    timestamptz not null default now()
);

create table if not exists meal_plan_ingredients (
  account_id   text not null references meal_plans(account_id) on delete cascade,
  id           text not null,
  name_en      text not null,
  name_sw      text not null default '',
  qty          text not null default '',
  grp          text not null default 'Pantry',
  price        int check (price >= 0),            -- null = price unknown
  at_home      boolean not null default false,
  swapped_from text,
  position     int not null default 0,
  primary key (account_id, id)
);

create table if not exists chat_messages (
  account_id text not null references accounts(id) on delete cascade,
  id         text not null,
  sender     text not null check (sender in ('user','afya')),
  body       text not null,
  actions    jsonb not null default '[]',
  source     text,
  kind       text,
  seq        bigint generated always as identity,
  created_at timestamptz not null default now(),
  primary key (account_id, id)
);
create index if not exists chat_messages_account_seq_idx on chat_messages (account_id, seq);

-- A member's observed price. Stays 'unverified' until someone reviews it.
create table if not exists price_reports (
  id            bigint generated always as identity primary key,
  account_id    text not null references accounts(id) on delete cascade,
  ingredient_id text not null default '',
  area          text not null,
  observed_on   date not null,
  quantity      text not null,
  price         int  not null check (price >= 0),
  source        text not null,
  status        text not null default 'unverified' check (status in ('unverified','verified','rejected')),
  created_at    timestamptz not null default now()
);
create index if not exists price_reports_account_idx on price_reports (account_id, created_at desc);

create table if not exists offline_items (
  account_id text not null references accounts(id) on delete cascade,
  item_id    text not null,
  position   int not null default 0,
  primary key (account_id, item_id)
);

-- Lists come back in the order the member put them in.
alter table pantry_items add column if not exists position int not null default 0;
alter table saved_items  add column if not exists position int not null default 0;

create table if not exists data_requests (
  id           bigint generated always as identity primary key,
  account_id   text not null references accounts(id) on delete cascade,
  kind         text not null check (kind in ('copy','correction','deletion')),
  detail       text not null default '',
  status       text not null default 'received' check (status in ('received','in_progress','completed','rejected','cancelled')),
  created_at   timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists data_requests_account_idx on data_requests (account_id, created_at desc);

-- What is left after an erasure: when it happened, nothing about who it was.
create table if not exists deletion_log (
  id         bigint generated always as identity primary key,
  role       text not null,
  deleted_at timestamptz not null default now()
);
