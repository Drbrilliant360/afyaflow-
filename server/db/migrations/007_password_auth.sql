-- Sign-in by phone number and password. One-time codes and email sign-in are retired.
-- Safe to run again, and safe on a database that already holds accounts made with one-time codes.
--
-- The password hash and the lockout counters live with the phone number in account_contacts,
-- apart from activity and care records, as the contact details always have.

alter table account_contacts
  add column if not exists password_hash       text,                    -- scrypt$N$r$p$salt$hash; null = no password set yet
  add column if not exists password_changed_at timestamptz,
  add column if not exists failed_attempts     int not null default 0,  -- wrong passwords in a row
  add column if not exists locked_until        timestamptz;             -- sign-in for this number is refused until then

-- Accounts made with a one-time code keep their number and get no password: they cannot sign in
-- until one is set (from a session that is still open, or by an operator).

-- Only numbers confirmed by a one-time code keep a verified_at. Numbers registered with a
-- password are not verified by anything, so the column no longer fills itself in.
alter table account_contacts alter column verified_at drop not null;
alter table account_contacts alter column verified_at drop default;

-- Email addresses are no longer a way in and are not kept. The accounts themselves stay;
-- the fictional demo accounts never had a contact row and are not touched.
delete from account_contacts where contact like '%@%';
alter table account_contacts drop column if exists kind;

-- From now on a contact is a phone number in E.164. NOT VALID: the rule applies to rows written
-- from here on and is not checked against rows already there, so it cannot stop this migration.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'account_contacts_phone_check' and conrelid = 'account_contacts'::regclass) then
    alter table account_contacts add constraint account_contacts_phone_check check (contact ~ '^\+[1-9][0-9]{7,14}$') not valid;
  end if;
end $$;

drop table if exists auth_codes;
