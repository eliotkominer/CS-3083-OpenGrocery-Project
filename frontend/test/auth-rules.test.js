import assert from "node:assert/strict";
import { test } from "node:test";
import { loginDestination, registrationPasswordError } from "../src/features/auth/authRules.js";

test("login resumes only a known route authorized for the signed-in role", () => {
  assert.equal(loginDestination("customer", "/lists/401/compare?view=all#totals"), "/lists/401/compare?view=all#totals");
  assert.equal(loginDestination("admin", "/admin/reports?from=2026-11-01"), "/admin/reports?from=2026-11-01");
  assert.equal(loginDestination("admin", "/admin/prices"), "/admin/prices");
  assert.equal(loginDestination("admin", "/admin/products"), "/admin/products");
  assert.equal(loginDestination("admin", "/admin/stores"), "/admin/stores");
  assert.equal(loginDestination("customer", "/admin/reports"), "/customer");
  assert.equal(loginDestination("customer", "/admin/prices"), "/customer");
  assert.equal(loginDestination("customer", "/admin/products"), "/customer");
  assert.equal(loginDestination("customer", "/admin/stores"), "/customer");
  assert.equal(loginDestination("admin", "/lists/401"), "/admin");
  for (const target of ["https://example.org", "//example.org", "/\\example.org", "/lists/../admin", "/lists/%2f%2fexample.org", {}]) {
    assert.equal(loginDestination("customer", target), "/customer");
  }
});

test("registration measures Unicode code points and UTF-8 bytes without trimming", () => {
  assert.ok(registrationPasswordError("😀".repeat(14)));
  assert.equal(registrationPasswordError("😀".repeat(15)), "");
  const boundary = " ".repeat(2) + "é".repeat(35);
  assert.equal(registrationPasswordError(boundary), "");
  assert.ok(registrationPasswordError(boundary + " "));
});
