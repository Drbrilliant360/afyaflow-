-- Fictional prototype records only. Asha M. and Neema K. are separate and never merged.
insert into accounts (id, display_name, lang, role, region) values
  ('asha',  'Asha M.',  'en', 'member', 'Dar es Salaam'),
  ('neema', 'Neema K.', 'en', 'member', 'Dar es Salaam')
on conflict (id) do nothing;

insert into consents (account_id) values ('asha'), ('neema') on conflict do nothing;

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

insert into recovery_plans (account_id, status, version, updated, next_review, restrictions, exercises, history) values
  ('neema', 'ready', 2, '2026-12-21', '2026-12-28', 'Stop if pain increases. No added load until review.',
   '[{"id":"ex1","name":"Seated knee extension","minutes":null,"reps":"2 × 10 each side","instructions":"Sit tall. Straighten one knee slowly, hold two seconds, lower with control.","stop":"Stop if you feel sharp pain or swelling."},
     {"id":"ex2","name":"Supported heel raise","minutes":null,"reps":"2 × 8","instructions":"Hold a chair. Rise onto your toes, pause, lower slowly.","stop":"Stop if you feel unsteady."},
     {"id":"ex3","name":"Short walk","minutes":10,"reps":null,"instructions":"Walk at a comfortable pace on level ground.","stop":"Stop and rest if pain increases."}]',
   '[{"version":1,"date":"2026-12-14","author":"Demo physiotherapist","reason":"Initial plan after assessment"},
     {"version":2,"date":"2026-12-21","author":"Demo physiotherapist","reason":"Added short walk"}]')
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
