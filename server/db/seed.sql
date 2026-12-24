-- Fictional prototype records only. Asha M. and Neema K. are separate and never merged.
-- Demo accounts have no phone number and no password, so they cannot sign in the usual way:
-- they are opened only through POST /api/auth/demo when DEMO_MODE=true. Safe to re-run.
insert into accounts (id, display_name, lang, role, region, is_demo) values
  ('asha',        'Asha M.',              'en', 'member',    'Dar es Salaam', true),
  ('neema',       'Neema K.',             'en', 'member',    'Dar es Salaam', true),
  ('demo-physio', 'Demo physiotherapist', 'en', 'clinician', 'Dar es Salaam', true)
on conflict (id) do update set is_demo = true;

insert into consents (account_id) values ('asha'), ('neema'), ('demo-physio') on conflict do nothing;

insert into today_sessions (account_id, routine_id, start_time, minutes, place) values
  ('asha', 'morning-mobility', '06:30', 15, 'Home')
on conflict do nothing;

insert into budgets (account_id, amount, people, meal, period) values ('asha', 5000, 1, 'Dinner', 'Per meal') on conflict do nothing;

insert into pantry_items (account_id, name) values ('asha','Rice'), ('asha','Onion'), ('asha','Tomato'), ('asha','Eggs') on conflict do nothing;

insert into saved_items (account_id, item_id) values ('asha','morning-mobility'), ('asha','rice-beans-mchicha') on conflict do nothing;

insert into reminders (id, account_id, kind, label, time, days, is_on) values
  ('r1', 'asha', 'workout',  'Morning mobility',      '06:20', '{Mon,Wed,Thu}', true),
  ('r2', 'asha', 'meal',     'Plan tonight''s meal',  '12:30', '{Thu}',         true),
  ('r3', 'asha', 'planning', 'Plan next week',        '17:00', '{Sun}',         false)
on conflict do nothing;

-- Demo clinic, its one clinician and Neema's sharing consent. Asha has no clinic linked.
insert into clinics (id, name, response_hours) values ('demo-clinic', 'Demo clinic', 'Mon–Fri, 08:00–16:00 EAT') on conflict do nothing;
insert into clinic_members (clinic_id, account_id) values ('demo-clinic', 'demo-physio') on conflict do nothing;
insert into clinic_shares (patient_id, clinic_id, fields, review_date, active) values
  ('neema', 'demo-clinic', '{"Assigned plan progress","Check-in answers","Review requests"}', '2026-12-28', true)
on conflict do nothing;
update consents set clinic_sharing = true where account_id = 'neema' and exists (select 1 from clinic_shares where patient_id = 'neema' and active);
update review_requests set clinic_id = 'demo-clinic' where patient = 'neema' and clinic_id is null;

insert into onboarding (account_id, onboarded, step) values ('asha', true, 7), ('neema', true, 7), ('demo-physio', true, 7) on conflict do nothing;
insert into preferences (account_id) values ('asha'), ('neema'), ('demo-physio') on conflict do nothing;
insert into progress_state (account_id, streak_weeks, week) values
  ('asha', 3, '{done,rest,done,today,planned,rest,planned}')
on conflict do nothing;
insert into offline_items (account_id, item_id) values ('asha', 'morning-mobility') on conflict do nothing;

-- Recovery plan: one row per version, one row per exercise. Version 2 is active.
insert into recovery_plans (account_id, status) values ('neema', 'ready') on conflict do nothing;
insert into recovery_plan_versions (patient_id, version, state, restrictions, next_review, reason, author_id, author_name, approved_on, retired_at) values
  ('neema', 1, 'retired', 'Stop if pain increases. No added load until review.', '2026-12-21', 'Initial plan after assessment', 'demo-physio', 'Demo physiotherapist', '2026-12-14', '2026-12-21T09:00:00+03:00'),
  ('neema', 2, 'active',  'Stop if pain increases. No added load until review.', '2026-12-28', 'Added short walk',              'demo-physio', 'Demo physiotherapist', '2026-12-21', null)
on conflict do nothing;
insert into recovery_plan_exercises (version_id, position, exercise_id, name, minutes, reps, instructions, stop_rule)
select v.id, x.position, x.exercise_id, x.name, x.minutes, x.reps, x.instructions, x.stop_rule
from recovery_plan_versions v
join (values
  (1, 0, 'ex1', 'Seated knee extension', null::int, '2 × 10 each side', 'Sit tall. Straighten one knee slowly, hold two seconds, lower with control.', 'Stop if you feel sharp pain or swelling.'),
  (1, 1, 'ex2', 'Supported heel raise',  null,      '2 × 8',            'Hold a chair. Rise onto your toes, pause, lower slowly.',                      'Stop if you feel unsteady.'),
  (2, 0, 'ex1', 'Seated knee extension', null,      '2 × 10 each side', 'Sit tall. Straighten one knee slowly, hold two seconds, lower with control.', 'Stop if you feel sharp pain or swelling.'),
  (2, 1, 'ex2', 'Supported heel raise',  null,      '2 × 8',            'Hold a chair. Rise onto your toes, pause, lower slowly.',                      'Stop if you feel unsteady.'),
  (2, 2, 'ex3', 'Short walk',            10,        null,               'Walk at a comfortable pace on level ground.',                                  'Stop and rest if pain increases.')
) as x(version, position, exercise_id, name, minutes, reps, instructions, stop_rule) on x.version = v.version
where v.patient_id = 'neema'
on conflict do nothing;

insert into clinic_appointments (clinic_id, id, patient_id, date, time, format, availability, confirmation, created_by) values
  ('demo-clinic', 'a1', 'neema', '2026-12-28', '10:00', 'In person', 'Demo physiotherapist free 10:00–10:30', 'confirmed', 'demo-physio')
on conflict do nothing;
insert into clinic_messages (clinic_id, id, patient_id, author_id, body, status, attempts, created_at) values
  ('demo-clinic', 'm1', 'neema', 'demo-physio', 'Your review is booked for 28 Dec at 10:00. Reply here if the time no longer suits you.', 'failed', 1, '2026-12-23T15:40:00+03:00')
on conflict do nothing;

insert into activities (id, account_id, title, title_sw, date, slot, time, kind, status, recurrence) values
  ('c1','asha','Morning mobility','Mazoezi mepesi ya asubuhi','2026-12-21','Morning','06:30','move','done','Selected days'),
  ('c2','asha','Rest day','Siku ya kupumzika','2026-12-22','Morning','','rest','planned','Every week'),
  ('c3','asha','Morning mobility','Mazoezi mepesi ya asubuhi','2026-12-23','Morning','06:30','move','done','Selected days'),
  ('c4','asha','Morning mobility','Mazoezi mepesi ya asubuhi','2026-12-24','Morning','06:30','move','planned','Selected days'),
  ('c5','asha','Plan tonight''s meal','Panga mlo wa leo usiku','2026-12-24','Afternoon','12:30','meal','planned','Once'),
  ('c6','asha','Evening check-in','Tathmini ya jioni','2026-12-24','Evening','19:00','checkin','planned','Every week'),
  ('c7','asha','Evening stretch','Kunyoosha mwili jioni','2026-12-25','Evening','18:30','move','planned','Once'),
  ('c8','asha','Rest day','Siku ya kupumzika','2026-12-26','Morning','','rest','planned','Every week'),
  ('c9','asha','Weekend walk','Matembezi ya wikendi','2026-12-27','Morning','07:00','move','planned','Every week')
on conflict do nothing;
