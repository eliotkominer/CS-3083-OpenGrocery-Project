import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout } from "node:timers/promises";

// Guards for tests that write to or clean up the database. They pass only
// inside test/run-isolated-auth.sh, which points PostgreSQL at a disposable
// cluster in /tmp/opengrocery-auth.* with the opengrocery_auth_test user.

export async function assertIsolatedDatabase(pool) {
  const socket = process.env.PGHOST;
  assert.ok(
    /^\/tmp\/opengrocery-auth\.[A-Za-z0-9]{8}$/.test(socket ?? "") && !process.env.PGHOSTADDR,
    "Run using the isolated test script, test/run-isolated-auth.sh",
  );
  const { rows: [{ isolated }] } = await pool.query(
    `SELECT current_user = 'opengrocery_auth_test' AND current_database() = 'postgres'
       AND inet_server_addr() IS NULL AND current_setting('data_directory') = $1 AS isolated`,
    [`${socket}/pgdata`],
  );
  assert.ok(isolated, "The database must be the disposable test database");
}

export async function availablePort(port = 0) {
  const listener = createServer().listen({ port, host: "127.0.0.1", exclusive: true });
  try {
    await once(listener, "listening");
  } catch (error) {
    if (error.code === "EADDRINUSE") assert.fail(`Test server port ${port} is already in use`);
    throw error;
  }
  const assigned = listener.address().port;
  await new Promise((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()));
  return assigned;
}

export async function startTestServer(args, { cwd, env, healthUrl, output }) {
  const token = randomUUID();
  const preload = new URL("./server-readiness.js", import.meta.url).href;
  const child = spawn(process.execPath, ["--import", preload, ...args], {
    cwd,
    env: { ...env, OPENGROCERY_TEST_HTTP_TOKEN: token },
    stdio: output ? ["ignore", "pipe", "pipe"] : "ignore",
  });
  let spawnError;
  child.once("error", (error) => { spawnError = error; });
  const closed = new Promise((resolve) => child.once("close", resolve));
  child.stdout?.on("data", output);
  child.stderr?.on("data", output);
  async function stop() {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await closed;
  }

  try {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (spawnError) throw spawnError;
      if (child.exitCode !== null || child.signalCode !== null) break;
      const response = await fetch(healthUrl, {
        headers: { "x-opengrocery-test-probe": "1" },
        redirect: "error",
        signal: AbortSignal.timeout(500),
      }).catch(() => null);
      if (response) {
        await response.body?.cancel();
        assert.equal(response.headers.get("x-opengrocery-test-ready") === token, true,
          `An unrelated server answered the readiness request at ${healthUrl}`);
        if (response.ok) return { stop };
      }
      await setTimeout(50);
    }
    assert.fail(`The spawned test server did not become ready at ${healthUrl}`);
  } catch (error) {
    await stop();
    throw error;
  }
}
