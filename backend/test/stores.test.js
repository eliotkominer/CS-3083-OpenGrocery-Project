import assert from "node:assert/strict";
import { test } from "node:test";
import "dotenv/config";
import pg from "pg";
import { signIn, startBackend } from "./backend-fixture.js";
import { assertIsolatedDatabase } from "./isolation.js";

// Store lookup (UC04) and store management (UC14) against the seed.
// Run through test/run-isolated-auth.sh, which applies migration 08 to a
// disposable database. Stores created here are deleted afterwards.

const NEW_STORE = {
  retailer_id: 2,
  branch_name: "  Union Square  ",
  street: "40 E 14th St",
  city: "New York",
  state: "ny",
  zip_code: "10003",
  latitude: "40.734",
  longitude: "-73.990",
};

test("Store lookup and management", async (t) => {
  const pool = new pg.Pool();
  const created = new Set();
  let backend;

  // Cleanup deletes only stores this test created, and only after the
  // database was confirmed to be the disposable one.
  t.after(async () => {
    await backend?.stop();
    if (created.size > 0) {
      await pool.query("DELETE FROM Store WHERE store_id = ANY($1::int[])", [[...created]]);
    }
    await pool.end();
  });

  await assertIsolatedDatabase(pool);
  backend = await startBackend();

  const morgan = await signIn(backend.base, "admin@example.invalid", process.env.DEMO_MORGAN_PASSWORD);
  const alex = await signIn(backend.base, "alex@example.invalid", process.env.DEMO_ALEX_PASSWORD);

  async function get(path) {
    const response = await fetch(backend.base + path);
    return { status: response.status, body: await response.json() };
  }

  async function write(method, path, body, session = morgan) {
    const response = await fetch(backend.base + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(session && { cookie: session.cookie }),
        ...(session?.csrfToken && { "X-CSRF-Token": session.csrfToken }),
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
    const result = { status: response.status, body: await response.json().catch(() => null) };
    if (method === "POST" && result.status === 201 && result.body?.store) created.add(result.body.store.store_id);
    return result;
  }

  const storeIds = async (query = "") => (await get(`/api/stores${query}`)).body.stores.map((s) => s.store_id);

  await t.test("lists every store by retailer, then ID (Q01)", async () => {
    assert.deepEqual(await storeIds(), [103, 102, 101, 104]);
  });

  await t.test("counts stores per retailer (Q13)", async () => {
    const { body } = await get("/api/retailers");
    assert.deepEqual(
      body.retailers.map(({ name, store_count }) => [name, store_count]),
      [["ALDI", 1], ["Target", 1], ["Walmart", 2]],
    );
  });

  await t.test("filters by city, state, retailer, and text", async () => {
    assert.deepEqual(await storeIds("?city=albany&state=ny"), [103, 102, 101]);
    assert.deepEqual(await storeIds("?retailer_id=1"), [101, 104]);
    assert.deepEqual(await storeIds("?search=BROOK"), [104]);
    assert.deepEqual(await storeIds("?search=%25"), [], "% is a literal character");
  });

  await t.test("rejects invalid filters with a message", async () => {
    for (const query of ["?state=New%20York", "?retailer_id=abc", "?search=a&search=b"]) {
      const { status, body } = await get(`/api/stores${query}`);
      assert.equal(status, 400, query);
      assert.ok(body.error, query);
    }
  });

  await t.test("shows a store's latest prices", async () => {
    const { body } = await get("/api/stores/101");
    assert.equal(body.store.retailer_name, "Walmart");
    assert.equal(body.prices.length, 11);
    assert.equal(body.prices.find((price) => price.name === "Bananas").price, "0.55");
    assert.equal((await get("/api/stores/999")).status, 404);
    assert.equal((await get("/api/stores/abc")).status, 400);
  });

  let storeId;

  await t.test("adds a store with cleaned values", async () => {
    const { status, body } = await write("POST", "/api/admin/stores", NEW_STORE);
    assert.equal(status, 201);
    storeId = body.store.store_id;
    assert.ok(storeId > 104, "IDs continue after the seed");
    assert.equal(body.store.branch_name, "Union Square");
    assert.equal(body.store.state, "NY");
    assert.equal(body.store.latitude, "40.734000");
    assert.deepEqual((await get(`/api/stores/${storeId}`)).body.prices, []);
  });

  await t.test("refuses a second store at the same address, ignoring case", async () => {
    const duplicate = { ...NEW_STORE, branch_name: "", street: " 40 e 14TH st ", city: "NEW YORK" };
    const { status, body } = await write("POST", "/api/admin/stores", duplicate);
    assert.equal(status, 409);
    assert.equal(body.error, "This retailer already has a store at that address");
  });

  await t.test("lets only one of five simultaneous identical adds succeed", async () => {
    const store = { ...NEW_STORE, street: "77 Race St", latitude: "", longitude: "" };
    const results = await Promise.all(
      Array.from({ length: 5 }, () => write("POST", "/api/admin/stores", store)),
    );
    assert.deepEqual(results.map((result) => result.status).sort(), [201, 409, 409, 409, 409]);
    assert.equal((await pool.query("SELECT 1 FROM Store WHERE retailer_id = $1 AND street = $2", [store.retailer_id, store.street])).rowCount, 1);
  });

  await t.test("edits every field, clearing the branch and coordinates", async () => {
    const edit = { ...NEW_STORE, branch_name: "", zip_code: "10003-1234", latitude: null, longitude: null };
    const { status, body } = await write("PATCH", `/api/admin/stores/${storeId}`, edit);
    assert.equal(status, 200);
    assert.equal(body.store.branch_name, null);
    assert.equal(body.store.zip_code, "10003-1234");
    assert.equal(body.store.latitude, null);
  });

  await t.test("refuses an edit onto another branch's address", async () => {
    const edit = { retailer_id: 1, street: "10 Demo Street", city: "Brooklyn", state: "NY", zip_code: "11201" };
    assert.equal((await write("PATCH", `/api/admin/stores/${storeId}`, edit)).status, 409);
  });

  await t.test("stores markup and quotes as plain text", async () => {
    const edit = { ...NEW_STORE, branch_name: `<b>O'Brien"s</b>` };
    const { body } = await write("PATCH", `/api/admin/stores/${storeId}`, edit);
    assert.equal(body.store.branch_name, `<b>O'Brien"s</b>`);
  });

  await t.test("rejects invalid store input", async () => {
    const invalid = {
      "a long state name": { state: "New York" },
      "a short ZIP code": { zip_code: "1001" },
      "a latitude without a longitude": { latitude: "40.7", longitude: "" },
      "a latitude above 90": { latitude: "91", longitude: "0" },
      "seven decimal places": { latitude: "1", longitude: "1.1234567" },
      "a blank street": { street: "   " },
      "a NUL character": { street: "a\u0000b" },
      "a 101-character city": { city: "x".repeat(101) },
      "a missing retailer": { retailer_id: undefined },
      "an unknown retailer": { retailer_id: 99 },
    };
    for (const [name, change] of Object.entries(invalid)) {
      const { status, body } = await write("POST", "/api/admin/stores", { ...NEW_STORE, ...change });
      assert.equal(status, 400, name);
      assert.ok(body.error, name);
    }
  });

  await t.test("rejects exact JSON digits that would round to valid store inputs", async () => {
    const fields = JSON.stringify(NEW_STORE);
    const invalid = [
      fields.replace('"retailer_id":2', '"retailer_id":2.00000000000000001'),
      fields.replace('"latitude":"40.734"', '"latitude":90.00000000000000001'),
      fields.replace('"longitude":"-73.990"', '"longitude":-73.99000000000000001'),
    ];
    for (const body of invalid) {
      assert.equal((await write("POST", "/api/admin/stores", body)).status, 400);
      assert.equal((await write("PATCH", `/api/admin/stores/${storeId}`, body)).status, 400);
    }
  });

  await t.test("reports unknown stores and invalid IDs", async () => {
    assert.equal((await write("PATCH", "/api/admin/stores/999", NEW_STORE)).status, 404);
    assert.equal((await write("PATCH", "/api/admin/stores/abc", NEW_STORE)).status, 400);
    assert.equal((await write("PUT", `/api/admin/stores/${storeId}`, NEW_STORE)).status, 404);
  });

  await t.test("allows only administrators with a valid token to write", async () => {
    const before = await storeIds();
    for (const [method, path] of [["POST", "/api/admin/stores"], ["PATCH", `/api/admin/stores/${storeId}`]]) {
      assert.equal((await write(method, path, NEW_STORE, alex)).status, 403);
      assert.equal((await write(method, path, NEW_STORE, null)).status, 401);
      for (const token of [undefined, "invalid", alex.csrfToken]) {
        const result = await write(method, path, NEW_STORE, { cookie: morgan.cookie, csrfToken: token });
        assert.equal(result.status, 403);
        assert.equal(result.body.code, "CSRF_INVALID");
      }
    }
    assert.deepEqual(await storeIds(), before, "Refused writes change nothing");
  });

  await t.test("enforces address uniqueness in PostgreSQL (migration 08)", async () => {
    await assert.rejects(
      pool.query(
        "INSERT INTO Store (retailer_id, street, city, state, zip_code) VALUES (1, ' 123 EXAMPLE street', 'albany', 'ny', '12207')",
      ),
      { code: "23505", constraint: "store_address_unique" },
    );
  });
});
