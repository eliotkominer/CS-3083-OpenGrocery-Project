import assert from "node:assert/strict";

export async function getCsrf(base, cookie) {
  const response = await fetch(`${base}/api/auth/csrf`, { headers: cookie ? { cookie } : {} });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const { csrfToken, authenticated } = await response.json();
  assert.ok(/^[A-Za-z0-9_-]{43}$/.test(csrfToken), "A token was returned");
  const header = response.headers.get("set-cookie");
  return { cookie: header?.split(";")[0] ?? cookie, csrfToken, authenticated, header };
}
