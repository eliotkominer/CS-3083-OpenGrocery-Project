import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer as createHttpServer } from "node:http";
import { createServer as createTcpServer } from "node:net";
import { test } from "node:test";
import { assertIsolatedDatabase, availablePort, startTestServer } from "./isolation.js";

test("the database guard rejects ambient and mismatched connections before a suite can write", async (t) => {
  for (const name of ["PGHOST", "PGHOSTADDR"]) {
    const previous = process.env[name];
    t.after(() => {
      if (previous === undefined) delete process.env[name];
      else process.env[name] = previous;
    });
  }

  const calls = [];
  const pool = { async query(sql, params) { calls.push({ sql, params }); return { rows: [{ isolated: false }] }; } };
  process.env.PGHOST = "/var/run/postgresql";
  await assert.rejects(assertIsolatedDatabase(pool), /Run using the isolated test script/);
  process.env.PGHOST = "/tmp/opengrocery-auth.Abc12345";
  process.env.PGHOSTADDR = "127.0.0.1";
  await assert.rejects(assertIsolatedDatabase(pool), /Run using the isolated test script/);
  assert.deepEqual(calls, []);

  delete process.env.PGHOSTADDR;
  await assert.rejects(assertIsolatedDatabase(pool), /database must be the disposable/);
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /inet_server_addr\(\) IS NULL AND current_setting\('data_directory'\) = \$1/);
  assert.deepEqual(calls[0].params, ["/tmp/opengrocery-auth.Abc12345/pgdata"]);
});

test("a listener without an HTTP response still occupies its port", async (t) => {
  const occupied = createTcpServer().listen(0, "127.0.0.1");
  await once(occupied, "listening");
  t.after(() => new Promise((resolve) => occupied.close(resolve)));
  await assert.rejects(availablePort(occupied.address().port), /already in use/);
});

test("an unrelated successful health response cannot establish child readiness", async (t) => {
  const unrelated = createHttpServer((req, res) => res.end("healthy")).listen(0, "127.0.0.1");
  await once(unrelated, "listening");
  t.after(() => new Promise((resolve) => unrelated.close(resolve)));
  await assert.rejects(startTestServer(["-e", "setInterval(() => {}, 1000)"], {
    env: process.env,
    healthUrl: `http://127.0.0.1:${unrelated.address().port}/health`,
  }), /unrelated server answered/);
});

test("the spawned HTTP server proves readiness with the child-specific marker", async (t) => {
  const port = await availablePort();
  const healthUrl = `http://127.0.0.1:${port}/health`;
  const server = await startTestServer(["-e", `require("node:http").createServer((req, res) => {
    res.end("healthy");
  }).listen(${port}, "127.0.0.1");`], { env: process.env, healthUrl });
  t.after(server.stop);
  const normalResponse = await fetch(healthUrl);
  assert.equal(await normalResponse.text(), "healthy");
  assert.equal(normalResponse.headers.has("x-opengrocery-test-ready"), false);
});
