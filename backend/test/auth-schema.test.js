import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { promisify } from "node:util";
import connectPgSimple from "connect-pg-simple";
import session from "express-session";
import pg from "pg";
import { parseEmail } from "../src/validation.js";

test("migration 07 on a fresh PostgreSQL database", async (t) => {
  assert.ok(process.env.PGHOST?.startsWith("/tmp/opengrocery-auth."));
  const pool = new pg.Pool();
  t.after(() => pool.end());
  const { rows: [{ isolated }] } = await pool.query("SELECT current_user = 'opengrocery_auth_test' AS isolated");
  assert.ok(isolated);
  const active = randomUUID();
  const deadline = new Date(Date.now() + 7 * 86_400_000).toISOString();
  const migration = await readFile(new URL("../../database/07_authentication_hardening.sql", import.meta.url), "utf8");

  await t.test("retains absolute cookie deadlines and removes expired or untrustworthy rows", async () => {
    const sessions = [
      [active, deadline],
      [randomUUID(), "2001-01-01T00:00:00Z"],
      [randomUUID(), "2026-02-30T00:00:00Z"],
      [randomUUID(), "2040-01-01T00:00:00"],
      [randomUUID(), null],
    ];
    for (const [id, expires] of sessions) {
      await pool.query(
        'INSERT INTO "session" (sid, sess, expire) VALUES ($1, $2, LOCALTIMESTAMP + INTERVAL \'20 days\')',
        [id, { cookie: { expires } }],
      );
    }
    await pool.query(migration);
    const { rows } = await pool.query(
      `SELECT expire::timestamptz AS expire, pg_typeof(expire)::text AS type FROM "session"`,
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].type, "timestamp with time zone");
    assert.equal(rows[0].expire.toISOString(), deadline);
    const indexes = await pool.query(`SELECT to_regclass('session_pkey') IS NOT NULL AS primary,
      to_regclass('session_expire_idx') IS NOT NULL AS expiry`);
    assert.ok(indexes.rows[0].primary && indexes.rows[0].expiry);
  });

  await t.test("the repeated New York hour has identical expiry under UTC and New York", async () => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(`UPDATE "session" SET expire = '2026-11-01T01:30:00-04:00'::timestamptz WHERE sid = $1`, [active]);
      for (const zone of ["UTC", "America/New_York"]) {
        await client.query("SELECT set_config('TimeZone', $1, true)", [zone]);
        for (const [instant, valid] of [["2026-11-01T05:29:59Z", true], ["2026-11-01T06:00:00Z", false]]) {
          const { rows } = await client.query(
            `SELECT expire >= to_timestamp(EXTRACT(epoch FROM $2::timestamptz)) AS valid
             FROM "session" WHERE sid = $1`,
            [active, instant],
          );
          assert.equal(rows[0].valid, valid, zone);
        }
      }
    } finally {
      await client.query("ROLLBACK");
      client.release();
    }
  });

  await t.test("the installed session store writes and reads the same instant across time zones", async () => {
    const PgStore = connectPgSimple(session);
    const nyPool = new pg.Pool({ options: "-c timezone=America/New_York" });
    const ny = new PgStore({ pool: nyPool, pruneSessionInterval: false });
    const utc = new PgStore({ pool, pruneSessionInterval: false });
    const id = randomUUID();
    const expires = new Date(Math.ceil((Date.now() + 60_000) / 1000) * 1000).toISOString();
    try {
      await promisify(ny.set).call(ny, id, { cookie: { expires }, userId: 301 });
      const { rows } = await pool.query('SELECT expire FROM "session" WHERE sid = $1', [id]);
      assert.equal(rows[0].expire.toISOString(), expires);
      const read = await promisify(utc.get).call(utc, id);
      assert.equal(read.cookie.expires, expires);
      await pool.query('UPDATE "session" SET expire = NOW() - INTERVAL \'1 day\' WHERE sid = $1', [id]);
      assert.ok(!(await promisify(ny.get).call(ny, id)));
      await promisify(ny.pruneSessions).call(ny);
      assert.equal((await pool.query('SELECT 1 FROM "session" WHERE sid = $1', [id])).rowCount, 0);
    } finally {
      await nyPool.end();
    }
  });

  await t.test("PostgreSQL enforces the API's canonical email format and uniqueness", async () => {
    const email = "canonical+review@example.invalid";
    const insert = (value) => pool.query(
      `INSERT INTO "User" (name, email, password_hash, role)
       VALUES ('Disposable schema check', $1, 'Unusable fixture', 'customer')`,
      [value],
    );
    try {
      assert.equal(parseEmail(email), email);
      await insert(email);
      await assert.rejects(insert(email), { code: "23505" });
      for (const value of [email.toUpperCase(), email + " ", email + "\uFEFF", "\u00A0" + email, email + "\u200B",
        email + "\n", email + "\t", "x@localhost", "x@-example.invalid", "ñ@example.invalid"]) {
        assert.ok(parseEmail(value) !== value);
        await assert.rejects(insert(value), { code: "23514" });
      }
    } finally {
      await pool.query('DELETE FROM "User" WHERE email = $1', [email]);
      await pool.query('DELETE FROM "session" WHERE sid = $1', [active]);
    }
  });
});
