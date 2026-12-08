import assert from "node:assert/strict";
import { test } from "node:test";
import pg from "pg";
import { startBackend } from "./backend-fixture.js";
import { assertIsolatedDatabase } from "./isolation.js";

test("public branch price history keeps exact observations and deterministic latest prices", async (t) => {
  const pool = new pg.Pool();
  let server;
  let fixtureIds = [];
  t.after(async () => {
    try {
      await server?.stop();
      if (fixtureIds.length) await pool.query("DELETE FROM PriceRecord WHERE price_record_id = ANY($1)", [fixtureIds]);
    } finally {
      await pool.end();
    }
  });

  await assertIsolatedDatabase(pool);
  server = await startBackend();
  async function get(store, product) {
    const response = await fetch(server.base + "/api/stores/" + store + "/products/" + product);
    return { status: response.status, body: await response.json() };
  }

  const seed = await get(101, 202);
  assert.equal(seed.status, 200);
  assert.equal(seed.body.store.store_id, 101);
  assert.equal(seed.body.product.product_id, 202);
  assert.deepEqual(seed.body.observations.map(({ price }) => price), ["0.59", "0.55"]);
  assert.equal(seed.body.latest.price, "0.55");
  assert.deepEqual(Object.keys(seed.body.latest).sort(), ["observed_at", "price", "price_record_id"]);
  assert.deepEqual(seed.body.stats, { count: 2, lowest: "0.55", highest: "0.59" });
  assert.equal((await get(103, 205)).body.observations.length, 1);

  const empty = await get(103, 212);
  assert.equal(empty.status, 200);
  assert.deepEqual(empty.body.observations, []);
  assert.equal(empty.body.latest, null);
  assert.deepEqual(empty.body.stats, { count: 0, lowest: null, highest: null });

  for (const [store, product] of [["invalid", 205], [103, 0], [2147483648, 205], [103, "205.5"]]) {
    assert.equal((await get(store, product)).status, 400);
  }
  assert.equal((await get(2147483647, 205)).status, 404);
  assert.equal((await get(103, 2147483647)).status, 404);

  const time = "2026-12-06 12:00:00.123456";
  for (const price of ["2.25", "2.25", "0.00"]) {
    const result = await pool.query(
      "INSERT INTO PriceRecord (store_id, product_id, price, observed_at) VALUES ($1, $2, $3, $4) RETURNING price_record_id",
      [103, 212, price, time],
    );
    fixtureIds.push(result.rows[0].price_record_id);
  }
  const tie = await get(103, 212);
  assert.equal(tie.status, 200);
  assert.deepEqual(tie.body.observations.map(({ price_record_id }) => price_record_id), fixtureIds);
  assert.deepEqual(tie.body.observations.map(({ price }) => price), ["2.25", "2.25", "0.00"]);
  assert.ok(tie.body.observations.every(({ observed_at }) => observed_at === "2026-12-06T12:00:00.123456"));
  assert.deepEqual(tie.body.latest, tie.body.observations.at(-1));
  assert.deepEqual(tie.body.stats, { count: 3, lowest: "0.00", highest: "2.25" });
  assert.deepEqual((await get(101, 212)).body.observations, []);
});

