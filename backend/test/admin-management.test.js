import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import pg from "pg";
import { getCsrf } from "./csrf-fixture.js";
import { assertIsolatedDatabase, availablePort, startTestServer } from "./isolation.js";

const demoKeys = ["DEMO_MORGAN_PASSWORD", "DEMO_ALEX_PASSWORD", "DEMO_JORDAN_PASSWORD"];
const seededProduct = 202;
const seededStore = 101;
const absentId = 2_147_483_647;
const productFields = { name: "Baker's <Oats>; 100%", unit: "oz", category: "Pantry", package_size: "99999999.99" };
const priceFields = { product_id: seededProduct, store_id: seededStore, price: "3.24" };

test("Administrator price and product management on disposable PostgreSQL", async (t) => {
  const pool = new pg.Pool();
  t.after(() => pool.end());
  await assertIsolatedDatabase(pool);
  assert.ok(demoKeys.every((key) => Boolean(process.env[key])), "Load the private demo password environment file");

  const port = await availablePort();
  const base = `http://127.0.0.1:${port}`;
  const env = { ...process.env, PORT: String(port), SESSION_SECRET: randomBytes(48).toString("hex"), NODE_ENV: "test" };
  for (const key of demoKeys) delete env[key];
  const server = await startTestServer(["src/server.js"], { env, healthUrl: `${base}/api/health/db` });
  t.after(server.stop);

  function request(path, { method = "GET", session, body, rawBody } = {}) {
    const headers = {};
    if (session?.cookie) headers.cookie = session.cookie;
    if (session?.csrfToken) headers["x-csrf-token"] = session.csrfToken;
    if (body !== undefined || rawBody !== undefined) headers["content-type"] = "application/json";
    return fetch(`${base}/api${path}`, { method, headers, body: rawBody ?? JSON.stringify(body) });
  }

  async function signIn(userId, passwordKey) {
    const { rows: [{ email, name }] } = await pool.query('SELECT email, name FROM "User" WHERE user_id = $1', [userId]);
    const response = await request("/auth/login", {
      method: "POST",
      session: await getCsrf(base),
      body: { email, password: process.env[passwordKey] },
    });
    assert.equal(response.status, 200, "Demo account sign-in failed");
    const { csrfToken } = await response.json();
    const cookie = response.headers.get("set-cookie")?.split(";")[0];
    assert.ok(cookie && csrfToken, "Demo sign-in returned a usable browser session");
    return { cookie, csrfToken, name, userId };
  }

  async function json(path, options, expectedStatus = 200) {
    const response = await request(path, options);
    assert.equal(response.status, expectedStatus, `${options?.method ?? "GET"} ${path}`);
    return response.json();
  }

  const admin = await signIn(304, demoKeys[0]);
  const alex = await signIn(301, demoKeys[1]);
  const jordan = await signIn(302, demoKeys[2]);
  const inspect = () => json("/admin/prices", { session: admin });
  const submitPrice = (body) => json("/admin/prices", { method: "POST", session: admin, body }, 201);
  const createProduct = (body) => json("/admin/products", { method: "POST", session: admin, body }, 201);
  const editProduct = (id, body) => json(`/admin/products/${id}`, { method: "PATCH", session: admin, body });

  const mutations = [
    ["POST", "/admin/prices", priceFields],
    ["POST", "/admin/products", productFields],
    ["PATCH", `/admin/products/${seededProduct}`, { name: "Rejected product edit" }],
  ];

  await t.test("anonymous and customer sessions cannot read or mutate administrator data", async () => {
    for (const [session, expected] of [[undefined, 401], [alex, 403], [jordan, 403]]) {
      await json("/admin/prices", { session }, expected);
      for (const [method, path, body] of mutations) {
        await json(path, { session, method, body }, expected);
      }
    }
  });

  await t.test("all administrator mutations require a valid session-bound CSRF token", async () => {
    for (const [method, path, body] of mutations) {
      for (const csrfToken of [undefined, "invalid", alex.csrfToken]) {
        const error = await json(path, { method, body, session: { cookie: admin.cookie, csrfToken } }, 403);
        assert.equal(error.code, "CSRF_INVALID");
      }
    }
  });

  await t.test("public store options show retailer, branch and address for existing store IDs", async () => {
    const { stores } = await json("/stores");
    assert.ok([101, 102, 103, 104].every((id) => stores.some(({ store_id }) => store_id === id)));
    const brooklyn = stores.find(({ store_id }) => store_id === 104);
    assert.equal(brooklyn.retailer_name, "Walmart");
    assert.equal(brooklyn.branch_name, "Brooklyn Test Branch");
    assert.equal(brooklyn.street, "10 Demo Street");
    assert.equal(brooklyn.city, "Brooklyn");
    assert.equal(stores.find(({ store_id }) => store_id === seededStore).branch_name, null);
    await json("/admin/prices/store-options", { session: admin }, 404);
  });

  await t.test("malformed JSON, non-object bodies and missing fields are rejected", async () => {
    for (const [method, path] of mutations) {
      await json(path, { method, session: admin, rawBody: "{" }, 400);
      for (const body of [null, [], "text", {}]) {
        await json(path, { method, session: admin, body }, 400);
      }
    }
  });

  await t.test("price entry rejects malformed IDs and returns 404 for missing references", async () => {
    for (const field of ["product_id", "store_id"]) {
      for (const value of [undefined, 0, -1, 101.3, "101.0", true, "unknown", absentId + 1]) {
        await json("/admin/prices", { method: "POST", session: admin, body: { ...priceFields, [field]: value } }, 400);
      }
      await json("/admin/prices", { method: "POST", session: admin, body: { ...priceFields, [field]: absentId } }, 404);
    }
  });

  await t.test("price entry rejects negative, unrepresentable, over-precision and malformed prices", async () => {
    for (const price of [undefined, null, true, [], {}, "", -1, "-0.01", "0.001", 1.001, "100000000.00", "1e2", "NaN", "3,49", "$3.49"]) {
      await json("/admin/prices", { method: "POST", session: admin, body: { ...priceFields, price } }, 400);
    }
    await json("/admin/prices", { method: "POST", session: admin,
      rawBody: '{"product_id":202,"store_id":101,"price":99999999.990000001}' }, 400);
    await json("/admin/prices", { method: "POST", session: admin,
      rawBody: '{"product_id":202.000000000000001,"store_id":101,"price":1}' }, 400);
  });

  await t.test("price entry rejects impossible calendar dates, times, offsets and malformed timestamps", async () => {
    for (const observed_at of [null, 0, "", "today", "2026-12-01", "0000-01-01T00:00", "2026-02-29T12:00",
      "2026-04-31T12:00", "2026-12-01T24:00", "2026-12-01T12:60", "2026-12-01T12:00:60",
      "2026-12-01T12:00:00.1234567", "2026-12-01T12:00:00Z", "2026-12-01T12:00:00-05:00"]) {
      await json("/admin/prices", { method: "POST", session: admin, body: { ...priceFields, observed_at } }, 400);
    }
  });

  await t.test("price entry refuses observation times in the future", async () => {
    const { rows: [{ count: before }] } = await pool.query("SELECT count(*) FROM PriceRecord");
    const { rows: [{ soon }] } = await pool.query(
      `SELECT to_char(LOCALTIMESTAMP + INTERVAL '1 hour', 'YYYY-MM-DD"T"HH24:MI') AS soon`,
    );
    for (const observed_at of [soon, "9999-12-31T23:59"]) {
      const { error } = await json("/admin/prices", { method: "POST", session: admin, body: { ...priceFields, observed_at } }, 400);
      assert.equal(error, "Observation time cannot be in the future");
    }
    const { rows: [{ count: after }] } = await pool.query("SELECT count(*) FROM PriceRecord");
    assert.equal(after, before);
  });

  await t.test("zero prices use the default database time and generated ID and attribute the authenticated administrator", async () => {
    const { rows: [{ earliest }] } = await pool.query("SELECT to_json(LOCALTIMESTAMP) AS earliest");
    const record = await submitPrice({ ...priceFields, store_id: 104, price: 0, user_id: alex.userId, price_record_id: 7 });
    assert.ok(Number.isInteger(record.price_record_id) && record.price_record_id > 537);
    assert.equal(record.user_id, admin.userId);
    assert.equal(record.price, "0.00");
    const { rows: [{ during_request, ...saved }] } = await pool.query(
      `SELECT price_record_id, product_id, store_id, user_id, price, to_json(observed_at) AS observed_at,
         observed_at BETWEEN $2::timestamp AND LOCALTIMESTAMP AS during_request
       FROM PriceRecord WHERE price_record_id = $1`,
      [record.price_record_id, earliest],
    );
    assert.ok(during_request);
    assert.deepEqual(saved, record);
    const observed = (await inspect()).attributed.find(({ price_record_id }) => price_record_id === record.price_record_id);
    assert.equal(observed.submitted_by, admin.name);
    assert.equal(observed.price, "0.00");
  });

  await t.test("newer prices win, older prices remain inspectable, and equal times break by higher record ID", async () => {
    const latest = async () => (await json(`/products/${seededProduct}/prices`)).prices.find(({ store_id }) => store_id === seededStore);
    const previous = await latest();
    const earlierRows = () => pool.query(
      "SELECT price_record_id, product_id, store_id, user_id, price, to_json(observed_at) AS observed_at FROM PriceRecord WHERE product_id = $1 ORDER BY price_record_id",
      [seededProduct],
    );
    const { rows: priorHistory } = await earlierRows();
    // A recent past time with microseconds: newer than every seeded price.
    const { rows: [{ observed_at }] } = await pool.query(
      `SELECT to_char(LOCALTIMESTAMP - INTERVAL '1 minute', 'YYYY-MM-DD"T"HH24:MI:SS') || '.123456' AS observed_at`,
    );
    const newer = await submitPrice({ ...priceFields, observed_at, price: "99999999.99" });
    assert.equal(newer.observed_at, observed_at);
    assert.equal((await latest()).price_record_id, newer.price_record_id);
    assert.equal((await latest()).observed_at, observed_at);
    assert.equal((await latest()).price, "99999999.99");

    const older = await submitPrice({ ...priceFields, observed_at: "2024-02-29T00:00" });
    assert.equal(older.observed_at, "2024-02-29T00:00:00");
    assert.equal((await latest()).price_record_id, newer.price_record_id);

    const tied = await submitPrice({ ...priceFields, observed_at, price: "9.32" });
    assert.ok(tied.price_record_id > newer.price_record_id);
    assert.equal((await latest()).price_record_id, tied.price_record_id);
    assert.equal((await latest()).price, "9.32");
    const { rows: afterHistory } = await earlierRows();
    assert.deepEqual(afterHistory.slice(0, priorHistory.length), priorHistory);
    const { attributed } = await inspect();
    for (const record of [newer, older, tied]) {
      assert.ok(attributed.some(({ price_record_id }) => price_record_id === record.price_record_id));
    }
    assert.ok(attributed.some(({ price_record_id }) => price_record_id === previous.price_record_id));
    for (const method of ["PATCH", "DELETE"]) {
      await json(`/admin/prices/${tied.price_record_id}`, { method, session: admin }, 404);
    }
  });

  await t.test("inspection separates historical submitters from NULL and distinguishes wholly unpriced products", async () => {
    const { attributed, unattributed, products_without_prices } = await inspect();
    assert.equal(attributed.find(({ price_record_id }) => price_record_id === 502).submitted_by, alex.name);
    assert.equal(attributed.find(({ price_record_id }) => price_record_id === 512).submitted_by, jordan.name);
    const anonymousRecord = unattributed.find(({ price_record_id }) => price_record_id === 503);
    assert.equal(anonymousRecord.submitted_by, null);
    assert.equal(anonymousRecord.product_name, "Large Eggs");
    assert.equal(anonymousRecord.retailer_name, "Walmart");
    assert.ok(unattributed.every(({ submitted_by }) => submitted_by === null));
    assert.ok(attributed.every(({ submitted_by }) => typeof submitted_by === "string"));
    for (const rows of [attributed, unattributed]) {
      const keys = rows.map(({ observed_at, price_record_id }) => [observed_at, price_record_id]);
      assert.deepEqual(keys, keys.toSorted(([timeA, idA], [timeB, idB]) => timeB.localeCompare(timeA) || idB - idA));
      for (const row of rows) {
        assert.ok(!["email", "password_hash", "role", "user_id", "sid", "csrfToken", "session"].some((key) => key in row));
      }
    }
    for (const id of ["-1", "0", "abc"]) await json(`/products/${id}/prices`, {}, 400);
    const milk = await json("/products/201/prices");
    assert.ok(milk.prices.length > 0 && !milk.prices.some(({ store_id }) => store_id === 102));
    assert.ok(!products_without_prices.some(({ product_id }) => product_id === 201));
    assert.ok(products_without_prices.some(({ product_id }) => product_id === 212));
  });

  await t.test("product creation and editing validate required values, field lengths, decimal sizes and IDs", async () => {
    const path = `/admin/products/${seededProduct}`;
    const invalidFields = [
      ["name", "\u0000"], ["name", "\u200b"], ["name", "\u200b\u2060 \u00a0"], ["brand", "\u200d"], ["name", "\u3164"], ["name", "\ufe0f\u034f\u00ad"], ["category", "\u115f\u1160"], ["name", "a".repeat(101)], ["name", "🍎".repeat(101)], ["name", 9],
      ["brand", "a".repeat(101)], ["brand", {}], ["variant", "a".repeat(101)], ["variant", []],
      ["unit", "a".repeat(21)], ["category", "a".repeat(101)],
      ...[null, true, [], "zero", "1e2", 0, "0.00", "-1", "0.015", 1.001, "100000000.00"].map((value) => ["package_size", value]),
    ];
    for (const field of ["name", "unit", "category", "package_size"]) {
      await json("/admin/products", { method: "POST", session: admin, body: { ...productFields, [field]: undefined } }, 400);
      invalidFields.push([field, " "]);
    }
    for (const [field, value] of invalidFields) {
      await json("/admin/products", { method: "POST", session: admin, body: { ...productFields, [field]: value } }, 400);
      await json(path, { method: "PATCH", session: admin, body: { [field]: value } }, 400);
    }
    await json(path, { method: "PATCH", session: admin, rawBody: '{"package_size":1.00000000000000001}' }, 400);
    for (const id of ["invalid", 0, -1, "202.0", absentId + 1]) {
      await json(`/admin/products/${id}`, { method: "PATCH", session: admin, body: { name: "Rejected" } }, 400);
    }
    await json(`/admin/products/${absentId}`, { method: "PATCH", session: admin, body: { name: "Not found" } }, 404);
  });

  await t.test("a generated product appears in the full public catalog and leaves the unpriced result when priced", async () => {
    const { products: before } = await json("/products");
    const created = await createProduct(productFields);
    assert.ok(Number.isInteger(created.product_id) && !before.some(({ product_id }) => product_id === created.product_id));
    assert.deepEqual(created, { ...productFields, product_id: created.product_id, brand: null, variant: null });
    const { products: after } = await json("/products");
    assert.deepEqual(after, [...before, created]);
    assert.deepEqual(await json(`/products?search=${encodeURIComponent(productFields.name)}`), { products: [created] });
    assert.deepEqual(await json(`/products/${created.product_id}/prices`), {
      product_id: created.product_id, product: created, prices: [],
    });
    assert.ok((await inspect()).products_without_prices.some(({ product_id }) => product_id === created.product_id));
    const price = await submitPrice({ ...priceFields, product_id: created.product_id });
    const data = await inspect();
    assert.ok(!data.products_without_prices.some(({ product_id }) => product_id === created.product_id));
    assert.equal(data.attributed.find(({ price_record_id }) => price_record_id === price.price_record_id).product_name, productFields.name);
    const variant = "🍎".repeat(100);
    assert.equal((await editProduct(created.product_id, { variant })).variant, variant);
  });

  await t.test("partial edits and nullable fields preserve historical and shopping-list references", async () => {
    const references = () => pool.query(
      `SELECT ARRAY(SELECT price_record_id FROM PriceRecord WHERE product_id = $1 ORDER BY price_record_id) AS prices,
         ARRAY(SELECT list_id FROM ShoppingListItem WHERE product_id = $1 ORDER BY list_id) AS lists`,
      [seededProduct],
    );
    const { rows: beforeReferences } = await references();
    assert.ok(beforeReferences[0].prices.length > 0 && beforeReferences[0].lists.length > 0);
    const { products: before } = await json("/products");
    const original = before.find(({ product_id }) => product_id === seededProduct);
    const edited = await editProduct(seededProduct, { name: "  Banana's Fresh  ", brand: "  Fruit Co  ", variant: "Ripe" });
    assert.deepEqual(edited, { ...original, name: "Banana's Fresh", brand: "Fruit Co", variant: "Ripe" });
    const cleared = await editProduct(seededProduct, { brand: null, variant: null });
    assert.deepEqual(cleared, { ...edited, brand: null, variant: null });
    assert.deepEqual((await references()).rows, beforeReferences);
    assert.deepEqual((await json("/products")).products, before.map((row) => row.product_id === seededProduct ? cleared : row));
    assert.deepEqual((await json(`/products/${seededProduct}/prices`)).product, cleared);
    const list = await json("/lists/401", { session: alex });
    const item = list.items.find(({ product_id }) => product_id === seededProduct);
    assert.equal(item.name, cleared.name);
    await json(`/admin/products/${seededProduct}`, { method: "DELETE", session: admin }, 404);
  });

  await t.test("inspection returns empty arrays when a result has no records", async () => {
    await pool.query(`INSERT INTO PriceRecord (product_id, store_id, price, user_id)
      SELECT product_id, $1, 0, $2 FROM Product AS product
      WHERE NOT EXISTS (SELECT 1 FROM PriceRecord WHERE product_id = product.product_id)`, [seededStore, admin.userId]);
    assert.deepEqual((await inspect()).products_without_prices, []);
    await pool.query("DELETE FROM PriceRecord");
    const { products } = await json("/products");
    assert.deepEqual(await inspect(), { attributed: [], unattributed: [], products_without_prices: products });
  });
});
