import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout } from "node:timers/promises";
import { getCsrf } from "./csrf-fixture.js";

const DEMO_KEYS = ["DEMO_ALEX_PASSWORD", "DEMO_JORDAN_PASSWORD", "DEMO_MORGAN_PASSWORD"];

async function freePort() {
  const listener = createServer().listen(0, "127.0.0.1");
  await once(listener, "listening");
  const { port } = listener.address();
  await new Promise((resolve) => listener.close(resolve));
  return port;
}

// Starts src/server.js on a free port with the demo passwords removed from
// its environment. Returns { base, stop }.
export async function startBackend() {
  const port = await freePort();
  const env = { ...process.env, PORT: String(port), NODE_ENV: "test" };
  for (const key of DEMO_KEYS) delete env[key];

  const child = spawn(process.execPath, ["src/server.js"], { env, stdio: "ignore" });
  const exited = once(child, "exit");
  const base = `http://127.0.0.1:${port}`;

  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (await fetch(`${base}/api/health`).then((res) => res.ok, () => false)) {
      return { base, stop: async () => { child.kill(); await exited; } };
    }
    await setTimeout(50);
  }
  child.kill();
  assert.fail("The backend did not start");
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
