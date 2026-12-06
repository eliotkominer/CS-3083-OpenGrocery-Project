-- Run after 06. Keep existing IDs, unique email constraint and session indexes.
BEGIN;

ALTER TABLE "User"
  DROP CONSTRAINT user_email_canonical_check,
  ADD CONSTRAINT user_email_api_canonical_check CHECK (
    email COLLATE "C" ~ $email$^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?([.][a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$$email$
  );

LOCK TABLE "session" IN ACCESS EXCLUSIVE MODE;

-- Cookie expiry is an ISO instant. Drop expired sessions and sessions whose
-- only available deadline is the ambiguous local timestamp.
DELETE FROM "session"
WHERE CASE
  WHEN (sess #>> '{cookie,expires}') ~
       '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$'
       AND pg_input_is_valid(sess #>> '{cookie,expires}', 'timestamp with time zone')
  THEN (sess #>> '{cookie,expires}')::timestamptz <= CURRENT_TIMESTAMP
  ELSE TRUE
END;

ALTER TABLE "session"
  ALTER COLUMN expire TYPE timestamptz(6)
  USING ((sess #>> '{cookie,expires}')::timestamptz(6));

COMMIT;
