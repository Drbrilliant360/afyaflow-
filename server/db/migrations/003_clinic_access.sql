-- Authorisation: clinics, clinician membership, per-patient sharing consent,
-- row ownership by (account, id) and a fuller access log.

create table if not exists clinics (
  id             text primary key,
  name           text not null unique,
  response_hours text not null default ''
);

create table if not exists clinic_members (
  clinic_id  text not null references clinics(id) on delete cascade,
  account_id text not null references accounts(id) on delete cascade,
  primary key (clinic_id, account_id)
);
create index if not exists clinic_members_account_idx on clinic_members (account_id);

-- One row per patient and clinic. Clinic routes need active = true.
create table if not exists clinic_shares (
  patient_id  text not null references accounts(id) on delete cascade,
  clinic_id   text not null references clinics(id) on delete cascade,
  fields      text[] not null default '{}',
  review_date date,
  active      boolean not null default false,
  updated_at  timestamptz not null default now(),
  revoked_at  timestamptz,
  primary key (patient_id, clinic_id)
);

create table if not exists consent_events (
  id         bigint generated always as identity primary key,
  account_id text not null references accounts(id) on delete cascade,
  choice     text not null,
  granted    boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists consent_events_account_idx on consent_events (account_id, created_at desc);

-- Ids are chosen by each device, so they are unique per account, not globally.
alter table activities drop constraint if exists activities_pkey;
alter table activities add constraint activities_pkey primary key (account_id, id);

alter table reminders drop constraint if exists reminders_pkey;
alter table reminders add constraint reminders_pkey primary key (account_id, id);
alter table reminders add column if not exists snoozed_until text;

alter table review_requests add column if not exists clinic_id text references clinics(id) on delete set null;
alter table review_requests add column if not exists owner_id text references accounts(id) on delete set null;
alter table review_requests drop constraint if exists review_requests_pkey;
alter table review_requests add constraint review_requests_pkey primary key (patient, id);
create index if not exists review_requests_clinic_idx on review_requests (clinic_id, created_at desc);

-- actor = account id of the reader/writer, subject = patient account id.
alter table access_log add column if not exists clinic_id text;
alter table access_log add column if not exists resource  text not null default '';
alter table access_log add column if not exists outcome   text not null default 'allowed';
create index if not exists access_log_subject_idx on access_log (subject, created_at desc);

create table if not exists clinic_appointments (
  clinic_id    text not null references clinics(id) on delete cascade,
  id           text not null,
  patient_id   text not null references accounts(id) on delete cascade,
  date         date not null,
  time         text not null,
  format       text not null check (format in ('In person','Phone call')),
  availability text not null default '',
  confirmation text not null default 'proposed' check (confirmation in ('proposed','confirmed','declined')),
  created_by   text references accounts(id) on delete set null,
  created_at   timestamptz not null default now(),
  primary key (clinic_id, id)
);
create index if not exists clinic_appointments_patient_idx on clinic_appointments (patient_id);

-- Routine messages only. urgent = true marks an escalation and is listed apart.
create table if not exists clinic_messages (
  clinic_id  text not null references clinics(id) on delete cascade,
  id         text not null,
  patient_id text not null references accounts(id) on delete cascade,
  author_id  text references accounts(id) on delete set null,
  body       text not null,
  urgent     boolean not null default false,
  status     text not null default 'draft' check (status in ('draft','sent','failed')),
  attempts   int not null default 0,
  sent_at    timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (clinic_id, id)
);
create index if not exists clinic_messages_patient_idx on clinic_messages (patient_id);
