-- Recovery plans: one row per approved version and one row per exercise.
-- recovery_plans keeps only the patient's current status.

create table if not exists recovery_plan_versions (
  id           bigint generated always as identity primary key,
  patient_id   text not null references accounts(id) on delete cascade,
  version      int  not null check (version >= 1),
  state        text not null check (state in ('active','retired')),
  restrictions text not null default '',
  next_review  date,
  reason       text not null default '',
  author_id    text references accounts(id) on delete set null,
  author_name  text not null default '',
  approved_on  date not null default current_date,
  created_at   timestamptz not null default now(),
  retired_at   timestamptz,
  unique (patient_id, version)
);
create unique index if not exists recovery_plan_one_active_idx on recovery_plan_versions (patient_id) where state = 'active';

create table if not exists recovery_plan_exercises (
  version_id   bigint not null references recovery_plan_versions(id) on delete cascade,
  position     int  not null,
  exercise_id  text not null,
  name         text not null,
  minutes      int,
  reps         text,
  instructions text not null default '',
  stop_rule    text not null default '',
  primary key (version_id, position)
);

-- Move plans stored by the first prototype (jsonb on recovery_plans) into rows.
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = current_schema() and table_name = 'recovery_plans' and column_name = 'exercises') then
    insert into recovery_plan_versions (patient_id, version, state, restrictions, next_review, reason, author_name, approved_on, retired_at)
    select p.account_id, (h->>'version')::int,
           case when (h->>'version')::int = p.version then 'active' else 'retired' end,
           case when (h->>'version')::int = p.version then p.restrictions else '' end,
           case when (h->>'version')::int = p.version then p.next_review end,
           coalesce(h->>'reason', ''), coalesce(h->>'author', ''),
           coalesce((h->>'date')::date, p.updated),
           case when (h->>'version')::int = p.version then null else now() end
    from recovery_plans p, jsonb_array_elements(p.history) h
    where (h->>'version') ~ '^[0-9]+$' and (h->>'version')::int >= 1
    on conflict (patient_id, version) do nothing;

    insert into recovery_plan_versions (patient_id, version, state, restrictions, next_review, approved_on)
    select p.account_id, p.version, 'active', p.restrictions, p.next_review, p.updated
    from recovery_plans p
    on conflict (patient_id, version) do nothing;

    insert into recovery_plan_exercises (version_id, position, exercise_id, name, minutes, reps, instructions, stop_rule)
    select v.id, e.ord - 1, coalesce(e.item->>'id', 'ex' || e.ord), coalesce(e.item->>'name', ''),
           case when (e.item->>'minutes') ~ '^[0-9]+$' then (e.item->>'minutes')::int end,
           e.item->>'reps', coalesce(e.item->>'instructions', ''), coalesce(e.item->>'stop', '')
    from recovery_plans p
    join recovery_plan_versions v on v.patient_id = p.account_id and v.version = p.version
    cross join lateral jsonb_array_elements(p.exercises) with ordinality as e(item, ord)
    on conflict (version_id, position) do nothing;

    alter table recovery_plans
      drop column version, drop column updated, drop column next_review,
      drop column restrictions, drop column exercises, drop column history;
  end if;
end $$;

alter table recovery_plans add column if not exists updated_at timestamptz not null default now();
