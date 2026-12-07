import assert from "node:assert/strict";
import { getCsrf } from "./csrf-fixture.js";
import { availablePort, startTestServer } from "./isolation.js";

const DEMO_KEYS = ["DEMO_ALEX_PASSWORD", "DEMO_JORDAN_PASSWORD", "DEMO_MORGAN_PASSWORD"];

// Starts src/server.js on a free port with the demo passwords removed from
// its environment. Returns { base, stop }.
export async function startBackend() {
  const port = await availablePort();
  const env = { ...process.env, PORT: String(port), NODE_ENV: "test" };
  for (const key of DEMO_KEYS) delete env[key];

  const base = `http://127.0.0.1:${port}`;
  const { stop } = await startTestServer(["src/server.js"], { env, healthUrl: `${base}/api/health/db` });
  return { base, stop };
}

// Signs in with a password and returns the session cookie and CSRF token.
export async function signIn(base, email, password) {
  const anonymous = await getCsrf(base);
  const response = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      cookie: anonymous.cookie,
      "X-CSRF-Token": anonymous.csrfToken,
    },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(response.status, 200, `${email} signs in`);
  const { csrfToken } = await response.json();
  return { cookie: response.headers.get("set-cookie").split(";")[0], csrfToken };
}
