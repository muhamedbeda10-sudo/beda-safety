-- A clock the tests can set, so that a date worked out by hand stays right for ever:
--   set local test.now = '2026-12-26 10:00+03'
-- Without it, now() is the real time. For the temporary test database only.
create or replace function pg_catalog.now() returns timestamptz
language sql stable parallel safe as $$
  select coalesce(nullif(current_setting('test.now', true), '')::timestamptz, transaction_timestamp())
$$;
