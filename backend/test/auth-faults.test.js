import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { request as forward } from "node:http";
import { createServer as httpsServer, request as tlsRequest } from "node:https";
import { createServer as portProbe } from "node:net";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";

import { Pool } from "pg";
import { getCsrf } from "./csrf-fixture.js";

assert.ok(process.env.PGHOST?.startsWith("/tmp/opengrocery-auth."), "Run using the isolated auth test script");
const pool = new Pool();
const demoKeys = ["DEMO_ALEX_PASSWORD", "DEMO_JORDAN_PASSWORD", "DEMO_MORGAN_PASSWORD"];

test("TLS and authentication failure paths", async (t) => {
  t.after(() => pool.end());
  assert.ok((await pool.query("SELECT current_user = 'opengrocery_auth_test' AS isolated")).rows[0].isolated);
  const { rows } = await pool.query('SELECT user_id, email FROM "User" WHERE user_id IN (301, 303) ORDER BY user_id');
  const [alex, placeholder] = rows;
  const password = process.env.DEMO_ALEX_PASSWORD;
  const probe = portProbe().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const origin = "http://127.0.0.1:" + probe.address().port;
  const cert = readFileSync(process.env.AUTH_TEST_CERT);
  const proxy = httpsServer({ cert, key: readFileSync(process.env.AUTH_TEST_KEY) }, (req, res) => {
    const upstream = forward(origin + req.url, {
      method: req.method, headers: { ...req.headers, "x-forwarded-proto": "https" },
    }, (upstreamResponse) => {
      res.writeHead(upstreamResponse.statusCode, upstreamResponse.headers);
      upstreamResponse.pipe(res);
    });
    upstream.on("error", () => res.destroy());
    req.pipe(upstream);
  }).listen(0, "127.0.0.1");
  await once(proxy, "listening");
  t.after(() => new Promise((resolve) => proxy.close(resolve)));
  const env = { ...process.env, PORT: String(probe.address().port), NODE_ENV: "test",
    SESSION_SECRET: randomBytes(32).toString("hex"), TRUST_PROXY: "loopback" };
  for (const key of demoKeys) delete env[key];
  await new Promise((resolve) => probe.close(resolve));
  const child = spawn(process.execPath, ["src/server.js"], { env, stdio: ["ignore", "pipe", "pipe"] });
  const ended = once(child, "close");
  let logs = "";
  child.stdout.on("data", (data) => { logs += data; });
  child.stderr.on("data", (data) => { logs += data; });
  t.after(async () => {
    child.kill();
    await ended;
  });

  let ready = false;
  for (let attempt = 0; attempt < 100 && !ready; attempt++) {
    ready = await fetch(origin + "/api/health/db").then((res) => res.ok).catch(() => false);
    if (!ready) await setTimeout(50);
  }
  assert.ok(ready);

  const sensitive = new Set(demoKeys.map((key) => process.env[key]));
  async function request(method, action, body, session) {
    if (method !== "GET" && typeof session !== "object") session = await getCsrf(origin, session);
    const cookie = typeof session === "object" ? session.cookie : session;
    const headers = cookie ? { cookie } : {};
    if (session?.csrfToken) {
      sensitive.add(session.csrfToken);
      headers["x-csrf-token"] = session.csrfToken;
    }
    if (body) headers["content-type"] = "application/json";
    return fetch(origin + "/api/auth/" + action, {
      method, body: JSON.stringify(body), headers, signal: AbortSignal.timeout(10000),
    });
  }
  function remember(header) {
    assert.ok(typeof header === "string");
    const cookie = header.split(";")[0];
    const signed = decodeURIComponent(cookie.slice(cookie.indexOf("=") + 1));
    const id = signed.slice(2, signed.lastIndexOf("."));
    assert.ok(id.length > 0);
    sensitive.add(id);
    return { cookie, id };
  }

  await t.test("failed-login responses are generic and run comparable bcrypt work", async () => {
    const unknown = "absent-" + randomUUID() + "@example.invalid";
    const attempts = [
      { email: alex.email, timings: [] },
      { email: unknown, timings: [] },
      { email: placeholder.email, timings: [] },
    ];
    for (let sample = 0; sample < 6; sample++) {
      for (const attempt of attempts) {
        const start = performance.now();
        const res = await request("POST", "login", { email: attempt.email, password: "wrong temporary password" });
        assert.equal(res.status, 401);
        assert.ok((await res.json()).error === "Invalid email or password");
        assert.ok(!res.headers.has("set-cookie"));
        if (sample) attempt.timings.push(performance.now() - start);
      }
    }
    const medians = attempts.map(({ timings }) => Math.round(timings.sort((a, b) => a - b)[2]));
    console.log("Median failed-login time (wrong, unknown, placeholder) in ms:", medians.join(", "));
  });

  await t.test("HTTPS login and logout issue compatible secure cookies", async () => {
    async function tls(action, body, session) {
      const headers = session ? { cookie: session.cookie, "x-csrf-token": session.csrfToken } : {};
      const data = body === undefined ? "" : JSON.stringify(body);
      if (data) {
        headers["content-type"] = "application/json";
        headers["content-length"] = Buffer.byteLength(data);
      }
      return new Promise((resolve, reject) => {
        tlsRequest({
          hostname: "127.0.0.1", port: proxy.address().port, path: "/api/auth/" + action,
          ca: cert, method: action === "csrf" ? "GET" : "POST", headers,
        }, (res) => {
          let payload = "";
          res.on("data", (chunk) => { payload += chunk; });
          res.on("end", () => resolve({
            status: res.statusCode, header: res.headers["set-cookie"]?.[0], payload: payload ? JSON.parse(payload) : null,
          }));
          res.on("error", reject);
        }).on("error", reject).end(data);
      });
    }
    {
      const preAuth = await tls("csrf");
      assert.equal(preAuth.status, 200);
      const anonymous = remember(preAuth.header);
      sensitive.add(preAuth.payload.csrfToken);
      const login = await tls("login", { email: alex.email, password }, { ...anonymous, csrfToken: preAuth.payload.csrfToken });
      assert.equal(login.status, 200);
      assert.ok(login.header.includes("Secure") && login.header.includes("HttpOnly") && login.header.includes("SameSite=Lax"));
      const { cookie } = remember(login.header);
      sensitive.add(login.payload.csrfToken);
      const logout = await tls("logout", undefined, { cookie, csrfToken: login.payload.csrfToken });
      assert.equal(logout.status, 204);
      assert.ok(logout.header.startsWith("opengrocery.sid=;") && logout.header.includes("Secure") &&
        logout.header.includes("Path=/") && logout.header.includes("HttpOnly") && logout.header.includes("SameSite=Lax"));
      assert.equal((await request("GET", "me", undefined, cookie)).status, 401);
    }
  });

  await pool.query("CREATE FUNCTION reject_fixture_write() RETURNS trigger LANGUAGE plpgsql AS " +
    "$$ BEGIN RAISE EXCEPTION 'simulated session write rejection'; END; $$");
  await t.test("logout reports store failure and preserves the session until a successful retry", async () => {
    const login = await request("POST", "login", { email: alex.email, password });
    assert.equal(login.status, 200);
    const { cookie, id } = remember(login.headers.get("set-cookie"));
    await pool.query('CREATE TRIGGER fault_fixture BEFORE DELETE ON "session" FOR EACH ROW EXECUTE FUNCTION reject_fixture_write()');
    try {
      const failed = await request("POST", "logout", undefined, cookie);
      assert.equal(failed.status, 500);
      assert.ok((await failed.json()).error === "Unable to end session");
      assert.ok(!failed.headers.has("set-cookie"));
      assert.equal((await pool.query('SELECT 1 FROM "session" WHERE sid = $1', [id])).rowCount, 1);
      assert.equal((await request("GET", "me", undefined, cookie)).status, 200);
    } finally {
      await pool.query('DROP TRIGGER fault_fixture ON "session"');
    }
    assert.equal((await request("POST", "logout", undefined, cookie)).status, 204);
    assert.equal((await request("GET", "me", undefined, cookie)).status, 401);
  });

  await t.test("failed registration session persistence preserves a concurrent successful login", async () => {
    const email = "race-" + randomUUID() + "@example.invalid";
    const pass = randomBytes(24).toString("hex");
    sensitive.add(pass);
    const registrationSession = await getCsrf(origin);
    const independentSession = await getCsrf(origin);
    const register = (session) => request("POST", "register", { name: "Disposable registration", email, password: pass }, session);
    const signIn = (session) => request("POST", "login", { email, password: pass }, session);

    const gate = await pool.connect();
    let registration;
    try {
      await gate.query("CREATE SEQUENCE fixture_session_writes");
      await gate.query("CREATE FUNCTION hold_first_session_write() RETURNS trigger LANGUAGE plpgsql AS " +
        "$$ BEGIN IF nextval('fixture_session_writes') = 1 THEN PERFORM pg_advisory_xact_lock(8216493); " +
        "RAISE EXCEPTION 'simulated session write rejection'; END IF; RETURN NEW; END; $$");
      await gate.query('CREATE TRIGGER fault_fixture BEFORE INSERT ON "session" FOR EACH ROW EXECUTE FUNCTION hold_first_session_write()');
      await gate.query("SELECT pg_advisory_lock(8216493)");
      try {
        registration = register(registrationSession);
        registration.catch(() => {});
        let held = false;
        for (let attempt = 0; attempt < 100 && !held; attempt++) {
          held = (await gate.query("SELECT is_called FROM fixture_session_writes")).rows[0].is_called;
          if (!held) await setTimeout(40);
        }
        assert.ok(held, "Registration reached the held session write");
        const login = await signIn(independentSession);
        assert.equal(login.status, 200);
        const { rows: [{ observed }] } = await gate.query("SELECT (last_value - 1)::int AS observed FROM fixture_session_writes");
        t.diagnostic(`Observed session writes for a successful login: ${observed}`);
        const { cookie } = remember(login.headers.get("set-cookie"));
        assert.equal((await request("GET", "me", undefined, cookie)).status, 200);

        await gate.query("SELECT pg_advisory_unlock(8216493)");
        const failedSignIn = await registration;
        assert.equal(failedSignIn.status, 201);
        assert.deepEqual(await failedSignIn.json(), { signInRequired: true });
        assert.ok(!failedSignIn.headers.has("set-cookie"));
        assert.equal((await gate.query('SELECT 1 FROM "User" WHERE email = $1', [email])).rowCount, 1);
        assert.equal((await request("GET", "me", undefined, cookie)).status, 200);
        const laterLogin = await signIn();
        assert.equal(laterLogin.status, 200);
        remember(laterLogin.headers.get("set-cookie"));
        assert.equal((await register()).status, 409);
      } finally {
        await gate.query("SELECT pg_advisory_unlock(8216493)");
        await registration?.catch(() => {});
        await gate.query('DROP TRIGGER fault_fixture ON "session"');
      }
    } finally {
      gate.release();
    }
    assert.ok(!logs.includes("simulated session write rejection"), "Logs omit database error detail");
    for (const value of sensitive) assert.ok(!logs.includes(value), "Logs omit private authentication material");
  });
});
