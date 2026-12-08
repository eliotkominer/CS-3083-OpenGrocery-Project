import express from "express";
import pool from "../db/pool.js";
import { SEARCH_STORES, STORE_NOT_FOUND, STORE_PRODUCT_HISTORY, STORE_WITH_LATEST_PRICES } from "../stores/storeQueries.js";
import { parseId, parseOptionalText, parseStateCode } from "../validation.js";

// Public store lookup (UC04). Builds on Part 2 Q01 (retailers and their
// stores) and Q18 (stores in a city and state). Every filter is optional.

const router = express.Router();
const MAX_FILTER_LENGTH = 100;

function readFilter(query, name) {
  const value = query[name];
  if (value !== undefined && typeof value !== "string") return undefined;
  return parseOptionalText(value, MAX_FILTER_LENGTH);
}

function parseFilters(query) {
  const search = readFilter(query, "search");
  const city = readFilter(query, "city");
  const state = readFilter(query, "state");
  const retailer = readFilter(query, "retailer_id");

  if (search === undefined || city === undefined || state === undefined || retailer === undefined) {
    return { error: "Each filter must be a single value of at most 100 characters" };
  }

  const filters = { search: search ?? "", city, state: null, retailerId: null };

  if (state !== null) {
    filters.state = parseStateCode(state);
    if (filters.state === null) return { error: "State must be a two-letter code, such as NY" };
  }

  if (retailer !== null) {
    filters.retailerId = parseId(retailer);
    if (filters.retailerId === null) return { error: "Invalid retailer ID" };
  }

  return { filters };
}

router.get("/", async (req, res) => {
  const { filters, error } = parseFilters(req.query);

  if (error) {
    return res.status(400).json({ error });
  }

  const { rows } = await pool.query(SEARCH_STORES, [
    filters.search, filters.city, filters.state, filters.retailerId,
  ]);

  res.json({ stores: rows });
});

router.get("/:storeId/products/:productId", async (req, res) => {
  const storeId = parseId(req.params.storeId);
  const productId = parseId(req.params.productId);
  if (storeId === null) return res.status(400).json({ error: "Invalid store ID" });
  if (productId === null) return res.status(400).json({ error: "Invalid product ID" });

  const { rows: [history] } = await pool.query(STORE_PRODUCT_HISTORY, [storeId, productId]);
  if (!history.store) return res.status(404).json(STORE_NOT_FOUND);
  if (!history.product) return res.status(404).json({ error: "Product not found" });
  return res.json(history);
});


// One store with the latest price of each product observed there.
router.get("/:storeId", async (req, res) => {
  const storeId = parseId(req.params.storeId);

  if (storeId === null) {
    return res.status(400).json({ error: "Invalid store ID" });
  }

  const { rows } = await pool.query(STORE_WITH_LATEST_PRICES, [storeId]);

  if (rows.length === 0) {
    return res.status(404).json(STORE_NOT_FOUND);
  }

  const prices = rows[0].product_id === null ? [] : rows.map(({ store, ...price }) => price);
  res.json({ store: rows[0].store, prices });
});

export default router;
