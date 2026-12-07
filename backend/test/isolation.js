import assert from "node:assert/strict";

// Guards for tests that write to or clean up the database. They pass only
// inside test/run-isolated-auth.sh, which points PostgreSQL at a disposable
// cluster in /tmp/opengrocery-auth.* with the opengrocery_auth_test user.

export async function assertIsolatedDatabase(pool) {
  assert.ok(
    process.env.PGHOST?.startsWith("/tmp/opengrocery-auth."),
    "Run using the isolated test script, test/run-isolated-auth.sh",
  );
  const { rows: [{ isolated }] } = await pool.query(
    "SELECT current_user = 'opengrocery_auth_test' AS isolated",
  );
  assert.ok(isolated, "The database must be the disposable test database");
}

// Fails when something already answers on one of the ports, so a test never
// talks to a development server and its database by mistake.
export async function assertPortsFree(ports) {
  for (const port of ports) {
    const occupied = await fetch(`http://127.0.0.1:${port}`, { signal: AbortSignal.timeout(1500) })
      .then(() => true, () => false);
    assert.ok(!occupied, `Test server port ${port} is already in use`);
  }
}
