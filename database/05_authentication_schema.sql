-- Run once after 04_part3_schema_changes.sql.
-- Keep the existing UNIQUE (email) constraint and require canonical email values.

BEGIN;

ALTER TABLE "User"
  ADD CONSTRAINT user_email_canonical_check
    CHECK (email <> '' AND email = lower(email) AND email !~ '[[:space:]]');

-- Schema used by connect-pg-simple.
CREATE TABLE "session" (
  sid VARCHAR PRIMARY KEY,
  sess JSON NOT NULL,
  expire TIMESTAMP(6) NOT NULL
);

CREATE INDEX session_expire_idx ON "session" (expire);

COMMIT;
