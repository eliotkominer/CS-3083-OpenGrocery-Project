import pool from "./pool.js";

// Runs several reads on one connection inside a read-only REPEATABLE READ
// transaction, so every query sees the same snapshot even if the data is
// changed concurrently between them.
export default async function withReadSnapshot(work) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;");
    const result = await work(client);
    await client.query("COMMIT;");
    return result;
  } catch (error) {
    await client.query("ROLLBACK;").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
