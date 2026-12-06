import express from "express";
import pool from "../db/pool.js";
import { requireRole } from "../middleware/auth.js";
import { findStore, STORE_NOT_FOUND } from "../stores/storeQueries.js";
import {
  parseCoordinate,
  parseId,
  parseOptionalText,
  parseRequiredText,
  parseStateCode,
  parseZipCode,
} from "../validation.js";

// Administrator store management (UC14): add a branch for an existing
// retailer and edit a branch's details. Stores are never deleted, because
// price records refer to them.

const router = express.Router();
const MAX_TEXT_LENGTH = 100;
const DUPLICATE_ADDRESS = { error: "This retailer already has a store at that address" };

router.use(requireRole("admin"));

// Validates every editable field. Returns { store } or { error }.
function parseStore(body) {
  const input = body ?? {};
  const retailerId = parseId(input.retailer_id);
  const branchName = parseOptionalText(input.branch_name, MAX_TEXT_LENGTH);
  const street = parseRequiredText(input.street, MAX_TEXT_LENGTH);
  const city = parseRequiredText(input.city, MAX_TEXT_LENGTH);
  const state = parseStateCode(input.state);
  const zipCode = parseZipCode(input.zip_code);

  if (retailerId === null) return { error: "Choose a retailer" };
  if (branchName === undefined) return { error: `Branch name must be at most ${MAX_TEXT_LENGTH} characters` };
  if (street === null) return { error: `Street is required and must be at most ${MAX_TEXT_LENGTH} characters` };
  if (city === null) return { error: `City is required and must be at most ${MAX_TEXT_LENGTH} characters` };
  if (state === null) return { error: "State must be a two-letter code, such as NY" };
  if (zipCode === null) return { error: "ZIP code must be five digits, optionally followed by -1234" };

  const blank = (value) => value === undefined || value === null || value === "";
  let latitude = null;
  let longitude = null;

  if (!blank(input.latitude) || !blank(input.longitude)) {
    latitude = parseCoordinate(input.latitude, 90);
    longitude = parseCoordinate(input.longitude, 180);
    if (latitude === null || longitude === null) {
      return {
        error: "Give both coordinates or neither: latitude from -90 to 90 and longitude from -180 to 180, with up to 6 decimal places",
      };
    }
  }

  return { store: [retailerId, branchName, street, city, state, zipCode, latitude, longitude] };
}

// Runs a store write in a transaction that holds a lock blocking other store
// writes, so the duplicate-address check and the write cannot interleave.
async function writeStore(res, values, write) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query("LOCK TABLE Store IN SHARE ROW EXCLUSIVE MODE");

    const retailer = await client.query("SELECT 1 FROM Retailer WHERE retailer_id = $1", [values[0]]);
    if (retailer.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Choose an existing retailer" });
    }

    const result = await write(client);
    if (result.error) {
      await client.query("ROLLBACK");
      return res.status(result.status).json({ error: result.error });
    }

    const store = await findStore(client, result.storeId);
    await client.query("COMMIT");
    res.status(result.created ? 201 : 200).json({ store });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

// Finds another store of the same retailer at the same street, city, state,
// and ZIP code, ignoring case and surrounding spaces.
async function hasDuplicateAddress(client, values, exceptStoreId = null) {
  const [retailerId, , street, city, state, zipCode] = values;
  const { rowCount } = await client.query(
    `
      SELECT 1 FROM Store
      WHERE retailer_id = $1
        AND lower(btrim(street)) = lower($2)
        AND lower(btrim(city)) = lower($3)
        AND upper(state) = $4
        AND zip_code = $5
        AND ($6::int IS NULL OR store_id <> $6);
    `,
    [retailerId, street, city, state, zipCode, exceptStoreId],
  );
  return rowCount > 0;
}

router.post("/", async (req, res) => {
  const { store: values, error } = parseStore(req.body);

  if (error) {
    return res.status(400).json({ error });
  }

  await writeStore(res, values, async (client) => {
    if (await hasDuplicateAddress(client, values)) return { status: 409, ...DUPLICATE_ADDRESS };

    const { rows } = await client.query(
      `
        INSERT INTO Store (retailer_id, branch_name, street, city, state, zip_code, latitude, longitude)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING store_id;
      `,
      values,
    );
    return { storeId: rows[0].store_id, created: true };
  });
});

router.patch("/:storeId", async (req, res) => {
  const storeId = parseId(req.params.storeId);

  if (storeId === null) {
    return res.status(400).json({ error: "Invalid store ID" });
  }

  const { store: values, error } = parseStore(req.body);

  if (error) {
    return res.status(400).json({ error });
  }

  await writeStore(res, values, async (client) => {
    const existing = await client.query("SELECT 1 FROM Store WHERE store_id = $1", [storeId]);
    if (existing.rowCount === 0) return { status: 404, ...STORE_NOT_FOUND };

    if (await hasDuplicateAddress(client, values, storeId)) return { status: 409, ...DUPLICATE_ADDRESS };

    await client.query(
      `
        UPDATE Store
        SET retailer_id = $1, branch_name = $2, street = $3, city = $4,
          state = $5, zip_code = $6, latitude = $7, longitude = $8
        WHERE store_id = $9;
      `,
      [...values, storeId],
    );
    return { storeId };
  });
});

export default router;
