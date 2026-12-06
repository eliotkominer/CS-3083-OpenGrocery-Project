import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:net";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import "dotenv/config";
import bcrypt from "bcryptjs";
import pg from "pg";
import { getCsrf } from "./csrf-fixture.js";

test("Backend authentication", async (t) => {
  const listener = createServer().listen(0, "127.0.0.1");
  await once(listener, "listening");
  const { port } = listener.address();
  await new Promise((resolve) => listener.close(resolve));

  const pool = new pg.Pool();
  const base = `http://127.0.0.1:${port}`;
  let server;
  let exited;
  let backendLog = "";
  const sessionIds = new Set();
  const tokens = new Set();
  const fixtureId = randomUUID();
  const email = `auth-test-${fixtureId}@example.invalid`;
  const deletedEmail = `deleted-${email}`;
  const password = `  ${"é".repeat(35)}`;
  const listName = `Authentication test ${fixtureId}`;
  const renamedList = `${listName} renamed`;
  let registration;
  let loginSession;
  const demoKeys = ["DEMO_ALEX_PASSWORD", "DEMO_JORDAN_PASSWORD", "DEMO_MORGAN_PASSWORD"];
  const demoPasswords = demoKeys.map((name) => process.env[name]);
  const backendEnv = { ...process.env, PORT: String(port), ENABLE_DEV_LOGIN: "true", NODE_ENV: "test" };
  for (const name of demoKeys) delete backendEnv[name];

  async function startBackend() {
    server = spawn(process.execPath, ["src/server.js"], {
      env: backendEnv,
      stdio: ["ignore", "pipe", "pipe"],
    });
    server.stdout.on("data", (data) => { backendLog += data; });
    server.stderr.on("data", (data) => { backendLog += data; });
    exited = once(server, "exit");
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const response = await fetch(`${base}/api/health`).catch(() => null);
      if (response?.ok) return;
      await setTimeout(50);
    }
    assert.fail("The backend did not start");
  }

  async function stopBackend() {
    server?.kill();
    await exited;
  }

  t.after(async () => {
    try {
      await stopBackend();
      await pool.query('DELETE FROM "session" WHERE sid = ANY($1::varchar[])', [[...sessionIds]]);
      await pool.query("DELETE FROM ShoppingList WHERE user_id = 301 AND name = ANY($1::text[])", [[listName, renamedList]]);
      await pool.query('DELETE FROM "User" WHERE email = ANY($1::text[])', [[email, deletedEmail]]);
    } finally {
      await pool.end();
    }
  });

  assert.ok(demoPasswords.every(Boolean), "Load the private demo password environment file");
  const demoUsers = await pool.query(
    'SELECT user_id, name, email, role FROM "User" WHERE user_id IN (301, 302, 304) ORDER BY user_id',
  );
  await startBackend();

  function rememberCookie(response) {
    const header = response.headers.get("set-cookie");
    assert.ok(header?.includes("HttpOnly") && header.includes("SameSite=Lax"));
    const cookieExpiry = Date.parse(header.match(/(?:^|; )Expires=([^;]+)/)?.[1]);
    assert.ok(Math.abs(cookieExpiry - Date.now() - 30 * 86_400_000) < 5000,
      "The cookie needs an absolute 30-day deadline");
    assert.ok(!header.includes("Secure"), "Local HTTP needs a usable cookie");

    const cookie = header.split(";")[0];
    const sessionId = sessionIdOf(cookie);
    sessionIds.add(sessionId);
    return { cookie, cookieExpiry, sessionId };
  }

  function sessionIdOf(cookie) {
    const signed = decodeURIComponent(cookie.slice(cookie.indexOf("=") + 1));
    return signed.slice(2, signed.lastIndexOf("."));
  }

  async function csrf(cookie) {
    const session = await getCsrf(base, cookie);
    tokens.add(session.csrfToken);
    sessionIds.add(sessionIdOf(session.cookie));
    return session;
  }

  function getLists(cookie) {
    return fetch(`${base}/api/lists`, { headers: { cookie } });
  }

  async function assertUser(response, expected) {
    const payload = await response.json();
    assert.deepEqual(Object.keys(payload).sort(), ["csrfToken", "user"]);
    assert.ok(typeof payload.csrfToken === "string");
    tokens.add(payload.csrfToken);
    assert.deepEqual(Object.keys(payload.user).sort(), ["email", "name", "role", "user_id"]);
    assert.deepEqual(payload.user, expected);
  }

  function getMe(cookie) {
    return fetch(`${base}/api/auth/me`, { headers: cookie ? { cookie } : {} });
  }

  function write(path, method, body, cookie, csrfToken, origin) {
    return fetch(base + "/api" + path, {
      method,
      headers: {
        "content-type": "application/json",
        ...(cookie && { cookie }),
        ...(csrfToken && { "x-csrf-token": csrfToken }),
        ...(origin && { origin }),
      },
      body,
    });
  }

  async function authPost(action, body, cookie) {
    const session = await csrf(cookie);
    return write("/auth/" + action, "POST", body, session.cookie, session.csrfToken);
  }

  async function signInDemo(index) {
    const user = demoUsers.rows[index];
    const response = await authPost("login", JSON.stringify({ email: user.email, password: demoPasswords[index] }));
    assert.equal(response.status, 200);
    const session = rememberCookie(response);
    await assertUser(response, user);
    return session;
  }

  async function mutationState() {
    const { rows: [state] } = await pool.query(`SELECT md5(jsonb_build_array(
      (SELECT jsonb_agg(to_jsonb(u) ORDER BY user_id) FROM "User" AS u),
      (SELECT jsonb_agg(to_jsonb(l) ORDER BY list_id) FROM shoppinglist AS l),
      (SELECT jsonb_agg(to_jsonb(i) ORDER BY list_id, product_id) FROM shoppinglistitem AS i),
      (SELECT jsonb_agg(to_jsonb(s) ORDER BY sid) FROM "session" AS s)
    )::text) AS fingerprint`);
    return state.fingerprint;
  }

  await t.test("anonymous CSRF tokens are short-lived, session-bound, and rotated by login", async () => {
    const first = await csrf();
    const second = await csrf();
    assert.equal(first.authenticated, false);
    assert.ok(first.csrfToken !== second.csrfToken, "Independent anonymous sessions use different tokens");
    const cookieExpiry = Date.parse(first.header.match(/(?:^|; )Expires=([^;]+)/)?.[1]);
    assert.ok(Math.abs(cookieExpiry - Date.now() - 600_000) < 2500, "Anonymous sessions last ten minutes");
    const retained = await csrf(first.cookie);
    assert.ok(retained.csrfToken === first.csrfToken);
    assert.ok(!retained.header);

    const beforeRejectedAuth = await mutationState();
    for (const action of ["login", "register"]) {
      for (const token of [undefined, "malformed", randomBytes(32).toString("base64url"), second.csrfToken]) {
        const denied = await write("/auth/" + action, "POST", "{", first.cookie, token);
        assert.equal(denied.status, 403);
        assert.equal((await denied.json()).code, "CSRF_INVALID");
        assert.ok(!denied.headers.has("set-cookie"));
      }
    }
    assert.ok(await mutationState() === beforeRejectedAuth, "Rejected authentication requests make no database changes");
    const user = demoUsers.rows[0];
    const login = await write("/auth/login", "POST", JSON.stringify({ email: user.email, password: demoPasswords[0] }),
      first.cookie, first.csrfToken);
    assert.equal(login.status, 200);
    const { cookie } = rememberCookie(login);
    const payload = await login.json();
    tokens.add(payload.csrfToken);
    assert.ok(payload.csrfToken !== first.csrfToken, "Authentication rotates the token");
    const old = await pool.query('SELECT 1 FROM "session" WHERE sid = $1', [sessionIdOf(first.cookie)]);
    assert.equal(old.rowCount, 0);
    assert.equal((await write("/auth/logout", "POST", "{}", cookie, first.csrfToken)).status, 403);
    assert.equal((await getMe(cookie)).status, 200);
  });

  await t.test("all protected mutation families reject missing and invalid tokens before handlers", async () => {
    const { cookie } = await signInDemo(0);
    const other = await csrf();
    const otherPort = new URL(base);
    otherPort.port = port === 5173 ? 5174 : 5173;
    const beforeRejectedWrites = await mutationState();
    for (const [method, path] of [
      ["POST", "/auth/logout"], ["POST", "/lists"], ["PATCH", "/lists/401"], ["DELETE", "/lists/401"],
      ["POST", "/lists/401/items"], ["PATCH", "/lists/401/items/202"], ["DELETE", "/lists/401/items/202"],
      ["POST", "/admin/future"],
    ]) {
      for (const token of [undefined, "x", other.csrfToken]) {
        const response = await write(path, method, "{", cookie, token, otherPort.origin);
        assert.equal(response.status, 403, method + " " + path);
        assert.equal((await response.json()).code, "CSRF_INVALID");
      }
    }
    assert.ok(await mutationState() === beforeRejectedWrites, "Rejected writes make no database changes");
    assert.equal((await getMe(cookie)).status, 200);
    assert.equal((await fetch(base + "/api/products")).status, 200);
  });

  await t.test("a session keeps its expiry and survives a backend restart", async () => {
    const { cookie, cookieExpiry, sessionId } = await signInDemo(0);

    async function storedExpiry() {
      const { rows } = await pool.query(
        'SELECT EXTRACT(epoch FROM expire::timestamptz)::float8 * 1000 AS expiry FROM "session" WHERE sid = $1',
        [sessionId],
      );
      return rows[0]?.expiry;
    }

    const expiry = await storedExpiry();
    assert.ok(Math.abs(expiry - cookieExpiry) < 2000, "PostgreSQL stores the same 30-day deadline");

    await stopBackend();
    await startBackend();
    const lists = await getLists(cookie);
    assert.equal(lists.status, 200);
    assert.ok(!lists.headers.has("set-cookie"), "Activity does not renew the cookie");
    assert.equal(await storedExpiry(), expiry);
    await pool.query(`UPDATE "session" SET sess = (sess::jsonb - 'csrfToken')::json WHERE sid = $1`, [sessionId]);
    const restored = await getMe(cookie);
    assert.equal(restored.status, 200);
    assert.ok(!restored.headers.has("set-cookie"));
    await assertUser(restored, demoUsers.rows[0]);
    const recovered = await csrf(cookie);
    assert.ok(recovered.authenticated);
    assert.equal(await storedExpiry(), expiry);

    await pool.query('UPDATE "session" SET expire = NOW() - INTERVAL \'1 day\' WHERE sid = $1', [sessionId]);
    assert.equal((await getLists(cookie)).status, 401);
    assert.equal((await getMe(cookie)).status, 401);
    assert.equal((await write("/auth/logout", "POST", "{}", cookie, recovered.csrfToken)).status, 401);
  });

  await t.test("registration validates input and signs in exactly one concurrent registrant", async () => {
    const valid = { name: "  Phase 1 test  ", email: `  ${email.toUpperCase()}  `, password };

    for (const body of [
      "{",
      JSON.stringify({ ...valid, name: undefined }),
      JSON.stringify({ ...valid, email: "invalid" }),
      JSON.stringify({ ...valid, password: "a".repeat(14) }),
      JSON.stringify({ ...valid, password: password + "a" }),
      JSON.stringify({ ...valid, password: "passwordpassword" }),
      JSON.stringify({ ...valid, role: "admin" }),
    ]) {
      const response = await authPost("register", body);
      assert.equal(response.status, 400);
      assert.ok(!response.headers.has("set-cookie"));
    }
    const before = await pool.query('SELECT 1 FROM "User" WHERE email = $1', [email]);
    assert.equal(before.rowCount, 0);

    const previous = await signInDemo(0);
    const responses = await Promise.all([
      authPost("register", JSON.stringify(valid), previous.cookie),
      authPost("register", JSON.stringify({ ...valid, email }), previous.cookie),
    ]);
    assert.deepEqual(responses.map(({ status }) => status).sort(), [201, 409]);
    const created = responses.find(({ status }) => status === 201);
    const conflict = responses.find(({ status }) => status === 409);
    assert.ok(!conflict.headers.has("set-cookie"));
    const { cookie, sessionId } = rememberCookie(created);
    assert.ok(sessionId !== previous.sessionId, "Registration starts a fresh session");
    assert.equal((await getLists(previous.cookie)).status, 401);
    const payload = await created.json();
    assert.deepEqual(Object.keys(payload).sort(), ["csrfToken", "user"]);
    assert.ok(typeof payload.csrfToken === "string");
    tokens.add(payload.csrfToken);
    assert.deepEqual(Object.keys(payload.user).sort(), ["email", "name", "role", "user_id"]);
    assert.equal(payload.user.name, "Phase 1 test");
    assert.ok(payload.user.email === email);
    assert.equal(payload.user.role, "customer");
    assert.ok(Number.isInteger(payload.user.user_id));

    const saved = await pool.query('SELECT password_hash FROM "User" WHERE email = $1', [email]);
    assert.equal(saved.rowCount, 1);
    const { password_hash: hash } = saved.rows[0];
    assert.equal(bcrypt.getRounds(hash), 12);
    assert.ok(await bcrypt.compare(password, hash));
    assert.ok(!(await bcrypt.compare(password.trim(), hash)));

    const lists = await getLists(cookie);
    assert.equal(lists.status, 200);
    assert.deepEqual(await lists.json(), { lists: [] });
    assert.equal((await fetch(`${base}/api/admin/reports`, { headers: { cookie } })).status, 403);
    registration = { cookie, sessionId, user: payload.user };
  });

  await t.test("password login handles bad credentials and replaces the old session", async () => {
    for (const body of ["{", "[]", JSON.stringify({ email, password: 5 })]) {
      assert.equal((await authPost("login", body)).status, 400);
    }
    for (const input of [
      { email, password: password.trim() },
      { email: `missing-${email}`, password },
    ]) {
      const refused = await authPost("login", JSON.stringify(input));
      assert.equal(refused.status, 401);
      assert.deepEqual(await refused.json(), { error: "Invalid email or password" });
      assert.ok(!refused.headers.has("set-cookie"));
    }
    const { rows: [legacy] } = await pool.query('SELECT email FROM "User" WHERE user_id = 303');
    const placeholder = await authPost("login", JSON.stringify({ email: legacy.email, password }));
    assert.equal(placeholder.status, 401);
    assert.deepEqual(await placeholder.json(), { error: "Invalid email or password" });
    assert.ok(!placeholder.headers.has("set-cookie"));

    const login = await authPost("login", JSON.stringify({
      email: `  ${email.toUpperCase()} `, password,
    }), registration.cookie);
    assert.equal(login.status, 200);
    loginSession = rememberCookie(login);
    await assertUser(login, registration.user);
    assert.ok(loginSession.sessionId !== registration.sessionId, "Login rotates the session");
    assert.equal((await getLists(registration.cookie)).status, 401);
    assert.equal((await getLists(loginSession.cookie)).status, 200);
  });

  await t.test("current user reloads the public user and database role", async () => {
    assert.equal((await getMe()).status, 401);
    const customer = await getMe(loginSession.cookie);
    assert.equal(customer.status, 200);
    await assertUser(customer, registration.user);

    await pool.query(`UPDATE "User" SET role = 'admin' WHERE email = $1`, [email]);
    try {
      const admin = await getMe(loginSession.cookie);
      assert.equal(admin.status, 200);
      await assertUser(admin, { ...registration.user, role: "admin" });
      assert.equal((await getLists(loginSession.cookie)).status, 403);
    } finally {
      await pool.query(`UPDATE "User" SET role = 'customer' WHERE email = $1`, [email]);
    }
  });

  await t.test("logout clears only the requested session and is safe to repeat", async () => {
    const secondLogin = await authPost("login", JSON.stringify({ email, password }));
    assert.equal(secondLogin.status, 200);
    const second = rememberCookie(secondLogin);
    const logout = await authPost("logout", undefined, loginSession.cookie);
    assert.equal(logout.status, 204);
    assert.equal(await logout.text(), "");
    const header = logout.headers.get("set-cookie");
    assert.ok(header?.startsWith("opengrocery.sid=;"));
    assert.ok(header.includes("Path=/") && header.includes("HttpOnly") && header.includes("SameSite=Lax"));
    assert.equal(Date.parse(header.match(/(?:^|; )Expires=([^;]+)/)?.[1]), 0);

    const removed = await pool.query('SELECT 1 FROM "session" WHERE sid = $1', [loginSession.sessionId]);
    assert.equal(removed.rowCount, 0);
    assert.equal((await getMe(loginSession.cookie)).status, 401);
    assert.equal((await write("/auth/logout", "POST", undefined, loginSession.cookie)).status, 401);
    assert.equal((await write("/auth/logout", "POST")).status, 401);
    assert.equal((await getMe(second.cookie)).status, 200);
  });

  await t.test("all provisioned demo accounts authenticate with their database roles", async () => {
    assert.equal(demoUsers.rowCount, 3);
    const alex = await signInDemo(0);
    await assertUser(await getMe(alex.cookie), demoUsers.rows[0]);
    const jordan = await signInDemo(1);
    await assertUser(await getMe(jordan.cookie), demoUsers.rows[1]);
    const morgan = await signInDemo(2);
    await assertUser(await getMe(morgan.cookie), demoUsers.rows[2]);
    assert.equal((await fetch(`${base}/api/admin/reports`, { headers: { cookie: morgan.cookie } })).status, 200);
    assert.equal((await getLists(morgan.cookie)).status, 403);
  });

  await t.test("a session whose account was deleted is refused", async () => {
    const created = await authPost("register", JSON.stringify({
      name: "Disposable deleted account", email: deletedEmail, password,
    }));
    assert.equal(created.status, 201);
    const { cookie } = rememberCookie(created);
    assert.equal((await getMe(cookie)).status, 200);
    assert.equal((await pool.query('DELETE FROM "User" WHERE email = $1', [deletedEmail])).rowCount, 1);
    assert.equal((await getMe(cookie)).status, 401);
  });

  await t.test("catalog, lists and reports work with password-authenticated sessions", async () => {
    const [alex, jordan, morgan] = await Promise.all([signInDemo(0), signInDemo(1), signInDemo(2)]);
    async function api(path, status, session, method = "GET", body) {
      const headers = session ? { cookie: session.cookie } : {};
      if (method !== "GET") headers["x-csrf-token"] = (await csrf(session.cookie)).csrfToken;
      if (body) headers["content-type"] = "application/json";
      const response = await fetch(`${base}/api${path}`, { method, headers, body: JSON.stringify(body) });
      assert.equal(response.status, status, `${method} ${path}`);
      return status === 204 ? null : response.json();
    }

    assert.equal((await api("/products", 200)).products.length, 12);
    assert.deepEqual((await api("/products?search=banana", 200)).products.map((product) => product.product_id), [202]);
    const { prices } = await api("/products/202/prices", 200);
    assert.equal(prices.find((price) => price.store_id === 101).price, "0.55");
    assert.deepEqual((await api("/products/212/prices", 200)).prices, []);
    await api("/lists", 401);
    await api("/admin/reports", 401);
    assert.ok((await api("/lists", 200, alex)).lists.some((list) => list.list_id === 401));
    assert.ok((await api("/lists", 200, jordan)).lists.some((list) => list.list_id === 402));
    await api("/lists/401", 404, jordan);
    await api("/lists/402", 404, alex);
    await api("/admin/reports", 403, alex);
    await api("/admin/reports", 403, jordan);
    await api("/lists", 403, morgan);
    const reports = await api("/admin/reports", 200, morgan);
    assert.deepEqual(reports.stores_by_retailer.map(({ store_count }) => store_count), [2, 1, 1]);
    assert.equal(reports.observations_by_month[0].observation_count, 37);
    const full = await api("/lists/401/compare", 200, alex);
    assert.deepEqual(full.stores.map(({ store_id, total }) => [store_id, total]),
      [[103, "11.25"], [101, "12.67"], [102, "13.25"], [104, "14.55"]]);
    const partial = await api("/lists/402/compare", 200, jordan);
    assert.deepEqual(partial.stores.filter(({ complete }) => !complete).map(({ store_id, total }) => [store_id, total]),
      [[102, null], [103, null]]);

    const { list } = await api("/lists", 201, alex, "POST", { name: listName });
    const path = `/lists/${list.list_id}`;
    await api(path, 404, jordan, "PATCH", { name: renamedList });
    await api(path, 404, jordan, "DELETE");
    await api(path, 200, alex, "PATCH", { name: renamedList });
    assert.equal((await api(path + "/compare", 200, alex)).item_count, 0);
    const item = { product_id: 202, quantity: 1.5 };
    await api(path + "/items", 404, jordan, "POST", item);
    await api(path + "/items", 201, alex, "POST", item);
    await api(path + "/items", 409, alex, "POST", item);
    await api(path + "/items/202", 404, jordan, "PATCH", { quantity: 2 });
    await api(path + "/items/202", 404, jordan, "DELETE");
    await api(path + "/items/202", 200, alex, "PATCH", { quantity: 2 });
    await api(path + "/items/202", 204, alex, "DELETE");
    await api(path + "/items", 201, alex, "POST", item);
    await api(path, 204, alex, "DELETE");
    await api(path, 404, alex);
    const orphan = await pool.query("SELECT 1 FROM ShoppingListItem WHERE list_id = $1", [list.list_id]);
    assert.equal(orphan.rowCount, 0);
  });

  await t.test("the retired development endpoint returns 404 even with the old flag", async () => {
    const response = await fetch(`${base}/api/dev/login/301`, { redirect: "manual" });
    assert.equal(response.status, 404);
    assert.ok(!response.headers.has("set-cookie"));
  });

  await t.test("the session row and backend logs keep authentication material private", async () => {
    const secondLogin = await authPost("login", JSON.stringify({ email, password }));
    assert.equal(secondLogin.status, 200);
    const { sessionId } = rememberCookie(secondLogin);
    const { rows: [{ sess }] } = await pool.query('SELECT sess FROM "session" WHERE sid = $1', [sessionId]);
    assert.deepEqual(Object.keys(sess).sort(), ["cookie", "csrfToken", "role", "userId"]);
    assert.equal(sess.userId, registration.user.user_id);
    assert.equal(sess.role, "customer");
    const { rows: [{ password_hash: hash }] } = await pool.query('SELECT password_hash FROM "User" WHERE email = $1', [email]);
    for (const value of [password, hash, ...demoPasswords, ...sessionIds, ...tokens]) {
      assert.ok(!backendLog.includes(value), "The backend log omits private authentication material");
    }
  });
});
