-- One-time fix for projects where an account already signed up BEFORE the
-- "first user becomes admin" trigger (see schema.sql's handle_new_user) was
-- in place. Re-running schema.sql already covers fresh projects going
-- forward; this script promotes an existing account.
--
-- Replace the email below with the account you want to make an administrator,
-- then run this once in the Supabase SQL editor.

update public.profiles
set role = 'System Administrator'
where email = 'jason.benabente@foundationu.com';
