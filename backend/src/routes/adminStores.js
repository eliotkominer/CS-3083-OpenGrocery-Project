import express from "express";
import pool from "../db/pool.js";
import { requireRole } from "../middleware/auth.js";
import parseStoreInput from "../stores/storeInput.js";
import { INSERT_STORE, STORE_NOT_FOUND, UPDATE_STORE, storeValues } from "../stores/storeQueries.js";
import { parseId } from "../validation.js";

// Administrator store management (UC14): add a branch for an existing
// retailer and edit a branch's details. Stores are never deleted, because
// price records refer to them. Migration 08's unique index allows one store
// per retailer and address.

const router = express.Router();

router.use(requireRole("admin"));

// Turns the database's constraint errors into the responses the API promises.
function writeErrorResponse(error) {
  if (error.code === "23505" && error.constraint === "store_address_unique") {
    return { status: 409, body: { error: "This retailer already has a store at that address" } };
  }
  if (error.code === "23503" && error.constraint === "store_retailer_id_fkey") {
    return { status: 400, body: { error: "Choose an existing retailer" } };
  }
  return null;
}

// Validates the body, runs one write statement, and answers with the saved
// store, the matching error, or 404 when the statement returned no row.
async function saveStore(req, res, sql, extraValues, successStatus) {
  const { store, error } = parseStoreInput(req.body);

  if (error) {
    return res.status(400).json({ error });
  }

  try {
    const { rows } = await pool.query(sql, [...storeValues(store), ...extraValues]);
    if (rows.length === 0) {
      return res.status(404).json(STORE_NOT_FOUND);
    }
    res.status(successStatus).json({ store: rows[0] });
  } catch (writeError) {
    const response = writeErrorResponse(writeError);
    if (!response) throw writeError;
    res.status(response.status).json(response.body);
  }
}

router.post("/", (req, res) => saveStore(req, res, INSERT_STORE, [], 201));

router.patch("/:storeId", (req, res) => {
  const storeId = parseId(req.params.storeId);

  if (storeId === null) {
    return res.status(400).json({ error: "Invalid store ID" });
  }

  return saveStore(req, res, UPDATE_STORE, [storeId], 200);
});

export default router;
