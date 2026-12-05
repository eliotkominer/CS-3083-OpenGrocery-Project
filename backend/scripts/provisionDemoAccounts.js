import "dotenv/config";
import { readFile } from "node:fs/promises";
import bcrypt from "bcryptjs";
import pool from "../src/db/pool.js";
import { BCRYPT_COST, newPasswordError } from "../src/passwords.js";

const variables = ["DEMO_ALEX_PASSWORD", "DEMO_JORDAN_PASSWORD", "DEMO_MORGAN_PASSWORD"];
const passwords = variables.map((name) => process.env[name]);

for (const [index, password] of passwords.entries()) {
  const error = newPasswordError(password);
  if (error) {
    console.error(`${variables[index]}: ${error}`);
    process.exit(1);
  }
}

try {
  const hashes = await Promise.all(passwords.map((password) => bcrypt.hash(password, BCRYPT_COST)));
  const sql = await readFile(new URL("../../database/06_demo_accounts.sql", import.meta.url), "utf8");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rowCount } = await client.query(sql, hashes);
    if (rowCount === variables.length) {
      await client.query("COMMIT");
      console.log("Provisioned three demonstration accounts.");
    } else {
      await client.query("ROLLBACK");
      console.error("Expected all three seeded accounts with placeholder passwords. Provisioning was rolled back.");
      process.exitCode = 1;
    }
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
} catch (error) {
  console.error("Demo provisioning failed:", error.code ?? error.name);
  process.exitCode = 1;
} finally {
  await pool.end();
}
