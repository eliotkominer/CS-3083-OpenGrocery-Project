import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import pg from "pg";
import { assertIsolatedDatabase } from "./isolation.js";

test("migration 08 on an isolated PostgreSQL database", async (t) => {
  const pool = new pg.Pool();
  t.after(() => pool.end());
  await assertIsolatedDatabase(pool);
  const migration = await readFile(new URL("../../database/08_store_address_uniqueness.sql", import.meta.url), "utf8");
  const db = await pool.connect();
  try {
    const snapshot = async () => (await db.query(`SELECT
      (SELECT jsonb_agg(to_jsonb(s) ORDER BY store_id) FROM Store s) AS stores,
      (SELECT jsonb_agg(to_jsonb(p) ORDER BY price_record_id) FROM PriceRecord p) AS prices`)).rows[0];
    const hasIndex = async () => (await db.query(`SELECT EXISTS (
      SELECT 1 FROM pg_index WHERE indexrelid = to_regclass('store_address_unique') AND indisunique AND indisvalid
    ) AS present`)).rows[0].present;
    const duplicateInsert = `INSERT INTO Store (store_id, retailer_id, street, city, state, zip_code)
      SELECT $1, retailer_id, '  ' || upper(street), lower(city) || ' ', lower(state), ' ' || zip_code
      FROM Store WHERE store_id = 101`;
    const original = await snapshot();
    assert.deepEqual(original.stores.map((store) => store.store_id), [101, 102, 103, 104]);
    assert.equal(await hasIndex(), false, "The harness applies migration 08 once");

    await t.test("refuses existing normalized duplicates and leaves both rows and index unchanged", async () => {
      await db.query(duplicateInsert, [2001]);
      const before = await snapshot();
      try {
        await assert.rejects(db.query(migration), /Resolve duplicate store addresses.*retailer 1: stores 101, 2001/);
      } finally {
        await db.query("ROLLBACK");
      }
      assert.equal(await hasIndex(), false);
      assert.deepEqual(await snapshot(), before);
      assert.equal((await db.query("DELETE FROM Store WHERE store_id = $1", [2001])).rowCount, 1);
    });

    await t.test("creates the valid unique index and preserves seed stores and price history", async () => {
      assert.deepEqual(await snapshot(), original);
      await db.query(migration);
      assert.equal(await hasIndex(), true);
      assert.deepEqual(await snapshot(), original);
    });

    await t.test("rejects direct duplicate inserts and updates without changing seed rows", async () => {
      const violation = { code: "23505", constraint: "store_address_unique" };
      await assert.rejects(db.query(duplicateInsert, [2002]), violation);
      await assert.rejects(db.query(`UPDATE Store AS store
        SET retailer_id = seed.retailer_id, street = upper(seed.street), city = lower(seed.city),
            state = lower(seed.state), zip_code = seed.zip_code
        FROM Store AS seed WHERE store.store_id = 102 AND seed.store_id = 101`), violation);
      assert.deepEqual(await snapshot(), original);
    });
  } finally {
    db.release();
  }
});
