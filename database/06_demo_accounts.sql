-- Executed with bound bcrypt hashes by backend/scripts/provisionDemoAccounts.js.
WITH demo (user_id, name, role, password_hash) AS (
  VALUES
    (301, 'Alex Example', 'customer', $1::text),
    (302, 'Jordan Example', 'customer', $2::text),
    (304, 'Morgan Admin', 'admin', $3::text)
)
UPDATE "User" AS account
SET password_hash = demo.password_hash
FROM demo
WHERE account.user_id = demo.user_id
  AND account.name = demo.name
  AND account.role = demo.role
  AND account.password_hash LIKE 'DEMO#_HASH#_%' ESCAPE '#';
